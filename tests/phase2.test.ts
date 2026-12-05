import assert from "node:assert/strict";
import test from "node:test";
import type { Socket } from "socket.io";
import { RoomManager } from "../server/rooms.js";
import { assertConserved } from "../server/ledger.js";
import type { RoomView } from "../shared/types.js";
import type { RoomStore, SavedRoom } from "../server/persistence.js";

function socket() {
  let view: RoomView | null = null;
  const client = {
    id: crypto.randomUUID(),
    data: {},
    join() {},
    leave() {},
    emit(event: string, value: RoomView) {
      if (event === "room:state") view = value;
    },
  } as unknown as Socket;
  return {
    client,
    get view() {
      return view;
    },
  };
}

const settings = {
  enabled: true,
  minBuyIn: 500,
  maxBuyIn: 3000,
  value: { chips: 100, amount: 10, currency: "₪" },
  approvalRequired: true,
};
function setup(gameNight = true) {
  const rooms = new RoomManager("http://localhost:4173");
  const room = rooms.create(false, gameNight);
  rooms.adminSetConfig(room.id, {
    paused: false,
    locked: false,
    autoDeal: false,
    turnSeconds: 35,
    startingStack: 1500,
  });
  const key = new URL(rooms.tableUrl(room)).searchParams.get("key")!;
  const tv = socket();
  assert.deepEqual(rooms.bindHost(tv.client, room.id, key), { ok: true });
  const connect = (name: string, buyIn?: number) => {
    const s = socket();
    const joined = rooms.joinPlayer(
      s.client,
      room.id,
      name,
      undefined,
      undefined,
      gameNight ? undefined : buyIn,
    );
    assert.equal(joined.ok, true);
    if (gameNight && buyIn !== undefined)
      assert.deepEqual(rooms.joinPoker(s.client, buyIn), { ok: true });
    return {
      client: s.client,
      get view() {
        return s.view;
      },
      id: s.client.data.playerId as string,
      token: joined.token as string,
    };
  };
  return { rooms, room, tv, key, connect };
}
function configure(ctx: ReturnType<typeof setup>) {
  assert.deepEqual(ctx.rooms.configureLedger(ctx.tv.client, settings), {
    ok: true,
  });
}
function conservation(room: ReturnType<typeof setup>["room"]) {
  const game = room.game;
  const inHand =
    !!game && !["waiting", "showdown", "gameover"].includes(game.phase);
  const activeIds = new Set(game?.players.map((player) => player.id) ?? []);
  assertConserved({
    boughtIn: Object.values(room.ledger!.accounts).map(
      (account) => account.boughtIn,
    ),
    activeStacks: (game?.players ?? [])
      .filter(
        (player) =>
          room.heldStacks[player.id] === undefined &&
          room.ledger!.accounts[player.id]?.finalStack === null,
      )
      .map((player) => player.stack),
    parkedStacks: Object.entries(room.heldStacks)
      .filter(([id]) => room.ledger!.accounts[id]?.finalStack === null)
      .map(([, amount]) => amount),
    finalStacks: Object.values(room.ledger!.accounts).flatMap((account) =>
      account.finalStack === null ? [] : [account.finalStack],
    ),
    pot: game?.pot ?? 0,
    inHand,
  });
  void activeIds;
}

test("buy-in bounds, locked settings, host permissions, and no quick-play tracking", () => {
  const ctx = setup();
  const guest = ctx.connect("Guest");
  assert.ok("error" in ctx.rooms.configureLedger(guest.client, settings));
  assert.ok(
    "error" in
      ctx.rooms.configureLedger(ctx.tv.client, { ...settings, minBuyIn: 525 }),
  );
  configure(ctx);
  assert.ok("error" in ctx.rooms.joinPoker(guest.client, 499));
  assert.ok("error" in ctx.rooms.joinPoker(guest.client, 3001));
  assert.deepEqual(ctx.rooms.joinPoker(guest.client, 1200), { ok: true });
  assert.equal(ctx.room.ledger!.accounts[guest.id].boughtIn, 1200);
  assert.ok(
    "error" in
      ctx.rooms.configureLedger(ctx.tv.client, { ...settings, minBuyIn: 600 }),
  );
  assert.ok("error" in ctx.rooms.approveLedger(guest.client, "anything", true));
  const quick = new RoomManager("http://localhost:4173");
  const room = quick.create(true);
  const tv = socket();
  const key = new URL(quick.tableUrl(room)).searchParams.get("key")!;
  quick.bindHost(tv.client, room.id, key);
  assert.ok("error" in quick.configureLedger(tv.client, settings));
});

test("standalone private table uses the same buy-in and ledger path", () => {
  const ctx = setup(false);
  configure(ctx);
  const a = ctx.connect("Avi", 1000);
  const b = ctx.connect("Dana", 1500);
  assert.equal(ctx.tv.view?.ledger?.rows.length, 2);
  assert.equal(
    a.view?.ledger?.rows.find((row) => row.id === b.id)?.boughtIn,
    1500,
  );
  assert.deepEqual(ctx.rooms.start(ctx.tv.client), { ok: true });
  conservation(ctx.room);
  assert.equal(ctx.room.game!.bigBlind, 10);
});

test("private table creation can start with tracking on", () => {
  const rooms = new RoomManager("http://localhost:4173");
  const tracked = rooms.create(false, false, true);
  assert.equal(tracked.ledger?.config.enabled, true);
  assert.equal(tracked.ledger?.config.minBuyIn, 500);
  assert.equal(tracked.ledger?.config.maxBuyIn, 3000);
  assert.equal(rooms.create().ledger, null);
  assert.equal(rooms.create(true, false, true).ledger, null);
});

test("tracking cannot be enabled after an untracked hand through a saved-off setting", () => {
  const ctx = setup();
  assert.deepEqual(
    ctx.rooms.configureLedger(ctx.tv.client, { ...settings, enabled: false }),
    { ok: true },
  );
  const a = ctx.connect("Avi");
  const b = ctx.connect("Dana");
  assert.deepEqual(ctx.rooms.joinPoker(a.client), { ok: true });
  assert.deepEqual(ctx.rooms.joinPoker(b.client), { ok: true });
  assert.deepEqual(ctx.rooms.start(ctx.tv.client), { ok: true });
  assert.ok("error" in ctx.rooms.configureLedger(ctx.tv.client, settings));
  assert.equal(ctx.room.ledger?.config.enabled, false);
});

test("an all-in player who wins is not credited an approved rebuy", () => {
  const ctx = setup();
  configure(ctx);
  const a = ctx.connect("Avi", 1000);
  ctx.connect("Dana", 1000);
  assert.deepEqual(ctx.rooms.start(ctx.tv.client), { ok: true });
  const game = ctx.room.game!;
  const player = game.players.find((seat) => seat.id === a.id)!;
  game.pot += player.stack;
  player.contributed += player.stack;
  player.stack = 0;
  conservation(ctx.room);
  assert.deepEqual(ctx.rooms.requestLedgerChips(a.client, "rebuy", 500), {
    ok: true,
  });
  assert.deepEqual(
    ctx.rooms.approveLedger(
      ctx.tv.client,
      ctx.room.ledger!.requests[0].id,
      true,
    ),
    { ok: true },
  );
  player.stack += game.pot;
  game.pot = 0;
  game.phase = "showdown";
  conservation(ctx.room);
  assert.deepEqual(ctx.rooms.start(ctx.tv.client), { ok: true });
  assert.equal(ctx.room.ledger!.accounts[a.id].boughtIn, 1000);
  assert.equal(ctx.room.ledger!.accounts[a.id].rebuys, 0);
  assert.equal(ctx.room.ledger!.requests.length, 0);
  conservation(ctx.room);
});

test("top-ups and rebuys credit only at next hand; over-max rejected; bust waits", () => {
  const ctx = setup();
  configure(ctx);
  const a = ctx.connect("Avi", 1000);
  const b = ctx.connect("Dana", 1000);
  assert.deepEqual(ctx.rooms.start(ctx.tv.client), { ok: true });
  const before = ctx.room.game!.players.find((p) => p.id === a.id)!.stack;
  assert.throws(() => ctx.room.game!.creditBetweenHands(a.id, 500));
  assert.equal(
    ctx.room.game!.players.find((p) => p.id === a.id)!.stack,
    before,
  );
  assert.ok("error" in ctx.rooms.requestLedgerChips(a.client, "top-up", 2100));
  assert.deepEqual(ctx.rooms.requestLedgerChips(a.client, "top-up", 500), {
    ok: true,
  });
  const request = ctx.room.ledger!.requests[0];
  assert.ok("error" in ctx.rooms.approveLedger(b.client, request.id, true));
  assert.deepEqual(ctx.rooms.approveLedger(ctx.tv.client, request.id, true), {
    ok: true,
  });
  assert.equal(
    ctx.room.game!.players.find((p) => p.id === a.id)!.stack,
    before,
  );
  ctx.room.game!.players.find((p) => p.id === a.id)!.stack +=
    ctx.room.game!.pot;
  ctx.room.game!.pot = 0;
  ctx.room.game!.phase = "showdown";
  assert.deepEqual(ctx.rooms.start(ctx.tv.client), { ok: true });
  assert.equal(ctx.room.ledger!.accounts[a.id].boughtIn, 1500);
  conservation(ctx.room);
  ctx.room.game!.phase = "showdown";
  ctx.room.game!.pot = 0;
  ctx.room.game!.players.find((p) => p.id === a.id)!.stack = 0;
  ctx.room.game!.players.find((p) => p.id === b.id)!.stack = 2500;
  assert.ok("error" in ctx.rooms.start(ctx.tv.client));
  assert.equal(ctx.tv.view?.ledger?.status, "Waiting for a rebuy");
  assert.deepEqual(ctx.rooms.requestLedgerChips(a.client, "rebuy", 500), {
    ok: true,
  });
  assert.deepEqual(
    ctx.rooms.approveLedger(
      ctx.tv.client,
      ctx.room.ledger!.requests.at(-1)!.id,
      true,
    ),
    { ok: true },
  );
  assert.deepEqual(ctx.rooms.start(ctx.tv.client), { ok: true });
  conservation(ctx.room);
});

test("leave, rejoin, and reconnect keep the same stack and conservation", () => {
  const ctx = setup();
  configure(ctx);
  const a = ctx.connect("Avi", 1000);
  ctx.connect("Dana", 1000);
  assert.deepEqual(ctx.rooms.start(ctx.tv.client), { ok: true });
  ctx.room.game!.players[0].stack += ctx.room.game!.pot;
  ctx.room.game!.pot = 0;
  ctx.room.game!.phase = "showdown";
  const stack = ctx.room.game!.players.find((p) => p.id === a.id)!.stack;
  assert.deepEqual(ctx.rooms.leavePoker(a.client), { ok: true });
  assert.equal(ctx.room.heldStacks[a.id], stack);
  conservation(ctx.room);
  assert.deepEqual(ctx.rooms.joinPoker(a.client), { ok: true });
  ctx.rooms.detach(a.client);
  const reconnected = socket();
  assert.equal(
    ctx.rooms.joinPlayer(reconnected.client, ctx.room.id, "Avi", a.token).ok,
    true,
  );
  assert.deepEqual(ctx.rooms.start(ctx.tv.client), { ok: true });
  conservation(ctx.room);
});

test("finish, close, public TV view, and private cards", () => {
  const ctx = setup();
  configure(ctx);
  const a = ctx.connect("Avi", 1000);
  const b = ctx.connect("Dana", 1000);
  assert.deepEqual(ctx.rooms.start(ctx.tv.client), { ok: true });
  assert.ok(ctx.tv.view?.game?.players.every((p) => p.cards === null));
  assert.equal(a.view?.game?.players.find((p) => p.id === b.id)?.cards, null);
  assert.equal(ctx.tv.view?.ledger?.rows.length, 2);
  assert.ok("error" in ctx.rooms.finishLedgerPlayer(a.client));
  ctx.room.game!.players[0].stack += ctx.room.game!.pot;
  ctx.room.game!.pot = 0;
  ctx.room.game!.phase = "showdown";
  assert.deepEqual(ctx.rooms.finishLedgerPlayer(a.client), { ok: true });
  assert.equal(ctx.room.ledger!.accounts[a.id].finalStack !== null, true);
  ctx.rooms.detach(b.client);
  assert.deepEqual(ctx.rooms.finishLedgerPlayer(ctx.tv.client, b.id), {
    ok: true,
  });
  conservation(ctx.room);
  assert.deepEqual(ctx.rooms.closeLedger(ctx.tv.client), { ok: true });
  assert.equal(ctx.tv.view?.ledger?.closed, true);
  assert.equal(
    ctx.tv.view?.ledger?.rows.reduce(
      (sum, row) => sum + (row.moneyMinor ?? 0),
      0,
    ),
    0,
  );
  assert.ok("error" in ctx.rooms.requestLedgerChips(a.client, "rebuy", 500));
  assert.ok("error" in ctx.rooms.start(ctx.tv.client));
  const late = socket();
  assert.ok("error" in ctx.rooms.joinPlayer(late.client, ctx.room.id, "Late"));
  const returning = socket();
  assert.equal(
    ctx.rooms.joinPlayer(returning.client, ctx.room.id, "Dana", b.token).ok,
    true,
  );
});

test("saved v1 ledger restores mid-hand with pending requests; old room restores without ledger", async () => {
  const saved = new Map<string, SavedRoom>();
  const store: RoomStore = {
    async load() {
      return [...saved.values()].map((v) => structuredClone(v));
    },
    async save(v) {
      saved.set(v.id, structuredClone(v));
    },
    async delete(id) {
      saved.delete(id);
    },
    async loadBans() {
      return [];
    },
    async saveBans() {},
  };
  const rooms = new RoomManager("http://localhost:4173", store);
  const room = rooms.create(false, true);
  const key = new URL(rooms.tableUrl(room)).searchParams.get("key")!;
  const tv = socket();
  rooms.bindHost(tv.client, room.id, key);
  assert.deepEqual(rooms.configureLedger(tv.client, settings), { ok: true });
  const a = socket();
  const b = socket();
  const ta = rooms.joinPlayer(a.client, room.id, "Avi").token;
  rooms.joinPlayer(b.client, room.id, "Dana");
  rooms.joinPoker(a.client, 1000);
  rooms.joinPoker(b.client, 1000);
  rooms.start(tv.client);
  rooms.requestLedgerChips(a.client, "top-up", 500);
  await rooms.drain();
  assert.equal(saved.get(room.id)?.version, 1);
  const restored = new RoomManager("http://localhost:4173", store);
  await restored.restore();
  assert.equal(restored.get(room.id)?.ledger?.requests.length, 1);
  const reconnect = socket();
  assert.equal(
    restored.joinPlayer(reconnect.client, room.id, "Avi", ta).ok,
    true,
  );
  assert.equal(reconnect.view?.ledger?.rows.length, 2);
  const legacy = structuredClone(saved.get(room.id)!);
  delete legacy.ledger;
  saved.set(room.id, legacy);
  const old = new RoomManager("http://localhost:4173", store);
  await old.restore();
  assert.equal(old.get(room.id)?.ledger, null);
});

test("random legal hands with a rebuy conserve every chip", () => {
  const ctx = setup();
  configure(ctx);
  const players = [ctx.connect("Avi", 1000), ctx.connect("Dana", 1000)];
  for (let hand = 0; hand < 12; hand++) {
    const busted = players.find(
      (player) =>
        ctx.room.ledger!.accounts[player.id].finalStack === null &&
        (ctx.room.game?.players.find((seat) => seat.id === player.id)?.stack ??
          ctx.room.heldStacks[player.id] ??
          1000) === 0,
    );
    if (busted) {
      assert.deepEqual(
        ctx.rooms.requestLedgerChips(busted.client, "rebuy", 500),
        { ok: true },
      );
      assert.deepEqual(
        ctx.rooms.approveLedger(
          ctx.tv.client,
          ctx.room.ledger!.requests.at(-1)!.id,
          true,
        ),
        { ok: true },
      );
    }
    assert.deepEqual(ctx.rooms.start(ctx.tv.client), { ok: true });
    conservation(ctx.room);
    for (
      let step = 0;
      step < 80 && ctx.room.game!.phase !== "showdown";
      step++
    ) {
      const game = ctx.room.game!;
      const actor = players.find(
        (player) => player.id === game.players[game.turn].id,
      )!;
      const legal = game.legalActions()!;
      const roll = Math.random();
      const action =
        roll < 0.18 && legal.toCall
          ? "fold"
          : roll < 0.42 && legal.canRaise
            ? "raise"
            : legal.canCheck
              ? "check"
              : "call";
      assert.deepEqual(
        ctx.rooms.act(
          actor.client,
          action,
          action === "raise"
            ? Math.min(legal.maxTotal, legal.minTotal + 50)
            : undefined,
        ),
        { ok: true },
      );
      conservation(ctx.room);
    }
    assert.equal(ctx.room.game!.phase, "showdown");
  }
  // Explicitly bust one stack, then check the next-hand rebuy path.
  const game = ctx.room.game!;
  const loser = game.players[0],
    winner = game.players[1];
  winner.stack += loser.stack;
  loser.stack = 0;
  conservation(ctx.room);
  const socket = players.find((player) => player.id === loser.id)!;
  assert.deepEqual(ctx.rooms.requestLedgerChips(socket.client, "rebuy", 500), {
    ok: true,
  });
  assert.deepEqual(
    ctx.rooms.approveLedger(
      ctx.tv.client,
      ctx.room.ledger!.requests.at(-1)!.id,
      true,
    ),
    { ok: true },
  );
  assert.deepEqual(ctx.rooms.start(ctx.tv.client), { ok: true });
  conservation(ctx.room);
});
