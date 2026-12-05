import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { networkInterfaces } from "node:os";
import { brotliCompress, gzip, constants } from "node:zlib";
import { promisify } from "node:util";
import { Server } from "socket.io";
import QRCode from "qrcode";
import { RoomManager } from "./rooms.js";
import { PostgresRoomStore } from "./persistence.js";
import { handleAdmin } from "./admin.js";
import { clientIp } from "./client-ip.js";

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || "0.0.0.0";
const root = resolve("dist/client");
const addresses = Object.values(networkInterfaces())
  .flat()
  .filter(
    (item) => item !== undefined && item.family === "IPv4" && !item.internal,
  );
const lan =
  addresses.find(
    (item) =>
      item && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(item.address),
  )?.address ||
  addresses[0]?.address ||
  "127.0.0.1";
const renderUrl = process.env.RENDER_EXTERNAL_URL?.replace(/\/$/, "");
const baseUrl =
  process.env.PUBLIC_BASE_URL ||
  (renderUrl === "https://poker-q84f.onrender.com"
    ? "https://poker.torly.co"
    : renderUrl) ||
  `http://${lan}:${PORT}`;
const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
};
const compressBrotli = promisify(brotliCompress);
const compressGzip = promisify(gzip);
const encodedFiles = new Map<string, Promise<Buffer>>();

let rooms: RoomManager;
const limits = new Map<string, { count: number; until: number }>();
function allowed(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const previous = limits.get(key);
  const next =
    previous && previous.until > now
      ? { count: previous.count + 1, until: previous.until }
      : { count: 1, until: now + windowMs };
  limits.set(key, next);
  if (limits.size > 10_000)
    for (const [id, entry] of limits) if (entry.until <= now) limits.delete(id);
  while (limits.size > 10_000) limits.delete(limits.keys().next().value!);
  return next.count <= max;
}
const server = http.createServer(async (request, response) => {
  if (await handleAdmin(request, response, rooms)) return;
  const url = new URL(
    request.url ?? "/",
    `http://${request.headers.host || "localhost"}`,
  );
  const sendJson = (status: number, value: unknown) => {
    response.writeHead(status, {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    });
    response.end(JSON.stringify(value));
  };
  if (url.pathname === "/api/health") return sendJson(200, { ok: true });
  if (
    (url.pathname === "/api/rooms" || url.pathname === "/api/nights") &&
    request.method === "POST"
  ) {
    const ip = clientIp(request.headers, request.socket.remoteAddress);
    if (!allowed(`create:${ip}`, 10, 60 * 60_000))
      return sendJson(429, { error: "Too many tables created. Try later." });
    if (rooms.count() >= 200)
      return sendJson(503, { error: "Table capacity reached." });
    let trackBuyIns = false;
    if (url.pathname === "/api/rooms") {
      let raw = "";
      for await (const chunk of request) {
        raw += chunk.toString();
        if (raw.length > 1024)
          return sendJson(413, { error: "Table options are too large." });
      }
      if (raw.trim()) {
        let options: unknown;
        try {
          options = JSON.parse(raw);
        } catch {
          return sendJson(400, { error: "Invalid table options." });
        }
        if (!options || typeof options !== "object" || Array.isArray(options))
          return sendJson(400, { error: "Invalid table options." });
        const flag = (options as { trackBuyIns?: unknown }).trackBuyIns;
        if (flag !== undefined && typeof flag !== "boolean")
          return sendJson(400, { error: "Track buy-ins must be on or off." });
        trackBuyIns = flag === true;
      }
    }
    const room = rooms.create(
      false,
      url.pathname === "/api/nights",
      trackBuyIns,
    );
    return sendJson(201, {
      code: room.id,
      tableUrl: rooms.tableUrl(room),
      joinUrl: rooms.joinUrl(room),
    });
  }
  const qrMatch = /^\/api\/rooms\/([A-Z2-9]{6})\/qr\.svg$/.exec(url.pathname);
  if (qrMatch) {
    const room = rooms.get(qrMatch[1]);
    if (!room) return sendJson(404, { error: "Room not found" });
    const svg = await QRCode.toString(rooms.joinUrl(room), {
      type: "svg",
      margin: 1,
      width: 280,
      color: { dark: "#172823", light: "#fffaf0" },
    });
    response.writeHead(200, {
      "content-type": "image/svg+xml",
      "cache-control": "no-store",
    });
    response.end(svg);
    return;
  }
  try {
    const relative = url.pathname === "/" ? "/index.html" : url.pathname;
    const path = resolve(root, `.${relative}`);
    if (path !== root && !path.startsWith(`${root}/`))
      throw new Error("Invalid path");
    const body = await readFile(path);
    const ext = extname(path);
    const acceptEncoding = request.headers["accept-encoding"] ?? "";
    const encoding =
      [".js", ".css"].includes(ext) && acceptEncoding.includes("br")
        ? "br"
        : [".js", ".css"].includes(ext) && acceptEncoding.includes("gzip")
          ? "gzip"
          : null;
    const key = `${path}:${encoding}`;
    if (encoding && !encodedFiles.has(key))
      encodedFiles.set(
        key,
        encoding === "br"
          ? compressBrotli(body, {
              params: { [constants.BROTLI_PARAM_QUALITY]: 5 },
            })
          : compressGzip(body),
      );
    const result = encoding ? await encodedFiles.get(key)! : body;
    const cache =
      ext === ".html"
        ? "no-store"
        : /^\/assets\/index-[\w-]+\.(js|css)$/.test(url.pathname)
          ? "public, max-age=31536000, immutable"
          : [".png", ".webp", ".avif", ".svg", ".woff2"].includes(ext)
            ? "public, max-age=2592000"
            : "public, max-age=3600";
    response.writeHead(200, {
      "content-type": types[ext] || "application/octet-stream",
      "cache-control": cache,
      "content-length": result.length,
      ...([".js", ".css"].includes(ext) ? { vary: "Accept-Encoding" } : {}),
      ...(encoding ? { "content-encoding": encoding } : {}),
    });
    response.end(result);
  } catch {
    sendJson(404, { error: "Not found" });
  }
});

const io = new Server(server, {
  serveClient: true,
  transports: ["websocket"],
  maxHttpBufferSize: 1e5,
});
rooms = new RoomManager(
  baseUrl,
  process.env.DATABASE_URL
    ? new PostgresRoomStore(process.env.DATABASE_URL)
    : undefined,
);
await rooms.restore();
io.on("connection", (socket) => {
  socket.on("host:watch", ({ code, key } = {}, ack = () => {}) =>
    ack(rooms.bindHost(socket, code, key)),
  );
  socket.on("host:claim", ({ key } = {}, ack = () => {}) =>
    ack(rooms.claimHost(socket, key)),
  );
  socket.on("host:end-night", (_payload = {}, ack = () => {}) =>
    ack(rooms.endNight(socket)),
  );
  socket.on("host:ledger:configure", (config = {}, ack = () => {}) =>
    ack(rooms.configureLedger(socket, config)),
  );
  socket.on("player:ledger:top-up", ({ kind, amount } = {}, ack = () => {}) =>
    ack(rooms.requestLedgerChips(socket, kind, amount)),
  );
  socket.on("host:ledger:approve", ({ id } = {}, ack = () => {}) =>
    ack(rooms.approveLedger(socket, id, true)),
  );
  socket.on("host:ledger:decline", ({ id } = {}, ack = () => {}) =>
    ack(rooms.approveLedger(socket, id, false)),
  );
  socket.on("player:ledger:finish", (_payload = {}, ack = () => {}) =>
    ack(rooms.finishLedgerPlayer(socket)),
  );
  socket.on("host:ledger:finish", ({ playerId } = {}, ack = () => {}) =>
    ack(rooms.finishLedgerPlayer(socket, playerId)),
  );
  socket.on("host:ledger:close", (_payload = {}, ack = () => {}) =>
    ack(rooms.closeLedger(socket)),
  );
  socket.on(
    "player:join",
    ({ code, name, token, avatar, buyIn } = {}, ack = () => {}) => {
      const ip = clientIp(socket.handshake.headers, socket.handshake.address);
      if (!allowed(`join:${ip}`, 60, 10 * 60_000))
        return ack({ error: "Too many join attempts. Try later." });
      ack(rooms.joinPlayer(socket, code, name, token, avatar, buyIn));
    },
  );
  socket.on("player:quick-join", ({ name, avatar } = {}, ack = () => {}) => {
    const ip = clientIp(socket.handshake.headers, socket.handshake.address);
    if (!allowed(`join:${ip}`, 60, 10 * 60_000))
      return ack({ error: "Too many join attempts. Try later." });
    ack(rooms.quickJoin(socket, name, avatar));
  });
  socket.on("player:avatar", ({ avatar } = {}, ack = () => {}) =>
    ack(rooms.setAvatar(socket, avatar)),
  );
  socket.on("player:show", (_payload = {}, ack = () => {}) =>
    ack(rooms.show(socket)),
  );
  socket.on("player:muck", (_payload = {}, ack = () => {}) =>
    ack(rooms.muck(socket)),
  );
  socket.on("player:social", ({ kind, content } = {}, ack = () => {}) =>
    ack(rooms.social(socket, kind, content)),
  );
  socket.on("player:action", ({ type, total } = {}, ack = () => {}) =>
    ack(rooms.act(socket, type, total)),
  );
  socket.on("night:poker:join", ({ buyIn } = {}, ack = () => {}) =>
    ack(rooms.joinPoker(socket, buyIn)),
  );
  socket.on("night:poker:leave", (_payload = {}, ack = () => {}) =>
    ack(rooms.leavePoker(socket)),
  );
  socket.on("night:board:create", ({ kind } = {}, ack = () => {}) =>
    ack(rooms.createBoard(socket, kind)),
  );
  socket.on("night:board:join", ({ id } = {}, ack = () => {}) =>
    ack(rooms.joinBoard(socket, id)),
  );
  socket.on("night:board:leave", ({ id } = {}, ack = () => {}) =>
    ack(rooms.leaveBoard(socket, id)),
  );
  socket.on(
    "night:board:action",
    ({ id, action, from, to, die } = {}, ack = () => {}) =>
      ack(rooms.boardAction(socket, id, action, from, to, die)),
  );
  socket.on("night:display", ({ ids } = {}, ack = () => {}) =>
    ack(rooms.setDisplay(socket, ids)),
  );
  socket.on("host:deal", ({ fresh } = {}, ack = () => {}) =>
    ack(rooms.start(socket, !!fresh)),
  );
  socket.on("disconnect", () => rooms.detach(socket));
});
setInterval(() => rooms.cleanup(), 60 * 60 * 1000).unref();
server.listen(PORT, HOST, () => {
  console.log(`\nVELVET ACE LIVE`);
  console.log(`Open on any device: ${baseUrl}`);
  console.log(
    `Phones must be on the same Wi-Fi. Set PUBLIC_BASE_URL if this address is not reachable.\n`,
  );
});
process.once("SIGTERM", () => {
  const forceExit = setTimeout(() => process.exit(0), 6000);
  io.close(() => {
    void rooms.drain(5000).finally(() => {
      clearTimeout(forceExit);
      process.exit(0);
    });
  });
});
