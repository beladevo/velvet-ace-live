import assert from "node:assert/strict";
import test from "node:test";
import type { Socket } from "socket.io";
import { RoomManager } from "../server/rooms.js";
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

function setup() {
  const rooms = new RoomManager("http://localhost:4173");
  const room = rooms.create(false, true);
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
  const players = ["Alex", "Sam", "Kim"].map((name) => {
    const connection = socket();
    const joined = rooms.joinPlayer(connection.client, room.id, name);
    assert.equal(joined.ok, true);
    assert.deepEqual(rooms.joinPoker(connection.client), { ok: true });
    return {
      client: connection.client,
      get view() {
        return connection.view;
      },
      token: joined.token as string,
      id: connection.client.data.playerId as string,
    };
  });
  return { rooms, room, key, tv, players };
}

const chips = (room: ReturnType<typeof setup>["room"]) =>
  (room.game?.players.reduce(
    (sum, player) => sum + player.stack,
    room.game.pot,
  ) ?? 0) +
  Object.values(room.heldStacks).reduce((sum, stack) => sum + stack, 0);

function finishHand(room: ReturnType<typeof setup>["room"]) {
  room.game!.players[0].stack += room.game!.pot;
  room.game!.pot = 0;
  room.game!.phase = "showdown";
}

test("leaving and reconnecting between hands preserve held chips", () => {
  const { rooms, room, tv, players } = setup();
  assert.deepEqual(rooms.start(tv.client), { ok: true });
  finishHand(room);
  room.game!.pot = 0;
  room.game!.players.forEach((player, index) => {
    player.stack = [2000, 1000, 1500][index];
  });
  const total = chips(room);
  assert.deepEqual(rooms.leavePoker(players[0].client), { ok: true });
  assert.equal(room.heldStacks[players[0].id], 2000);
  assert.deepEqual(rooms.start(tv.client), { ok: true });
  assert.equal(
    room.game!.players.some((player) => player.id === players[0].id),
    false,
  );
  assert.equal(chips(room), total);
  finishHand(room);
  assert.deepEqual(rooms.joinPoker(players[0].client), { ok: true });
  assert.deepEqual(rooms.start(tv.client), { ok: true });
  assert.ok(
    room.game!.players.find((player) => player.id === players[0].id)!.stack >=
      1980,
  );
  assert.equal(chips(room), total);
  finishHand(room);
  rooms.detach(players[0].client);
  assert.ok(room.heldStacks[players[0].id] !== undefined);
  assert.deepEqual(rooms.start(tv.client), { ok: true });
  const reconnect = socket();
  assert.equal(
    rooms.joinPlayer(reconnect.client, room.id, "Alex", players[0].token).ok,
    true,
  );
  finishHand(room);
  assert.deepEqual(rooms.start(tv.client), { ok: true });
  assert.equal(chips(room), total);
});

test("an automatic hand never recreates busted stacks", () => {
  const { rooms, room, tv } = setup();
  assert.deepEqual(rooms.start(tv.client), { ok: true });
  room.game!.phase = "showdown";
  room.game!.pot = 0;
  room.game!.players[0].stack = 4500;
  room.game!.players[1].stack = 0;
  room.game!.players[2].stack = 0;
  assert.ok("error" in rooms.start(tv.client));
  assert.deepEqual(
    room.game!.players.map((player) => player.stack),
    [4500, 0, 0],
  );
  rooms.adminSetConfig(room.id, {
    paused: false,
    locked: false,
    autoDeal: true,
    turnSeconds: 35,
    startingStack: 1500,
  });
  assert.equal(room.autoTimer, null);
});

test("a player phone can host without receiving other players' cards", () => {
  const { rooms, room, key, tv, players } = setup();
  assert.ok("error" in rooms.claimHost(players[1].client, "wrong"));
  assert.deepEqual(rooms.claimHost(players[0].client, key), { ok: true });
  assert.equal(players[0].view?.isHost, true);
  assert.equal(players[1].view?.isHost, false);
  assert.deepEqual(rooms.setDisplay(players[0].client, ["poker"]), {
    ok: true,
  });
  assert.ok("error" in rooms.setDisplay(players[1].client, ["poker"]));
  assert.deepEqual(rooms.start(players[0].client), { ok: true });
  assert.ok(tv.view?.game?.players.every((player) => player.cards === null));
  assert.ok(
    players[0].view?.game?.players.find((player) => player.id === players[0].id)
      ?.cards,
  );
  assert.ok(
    players[0].view?.game?.players.find((player) => player.id === players[1].id)
      ?.cards === null,
  );
  room.game!.phase = "showdown";
  assert.deepEqual(rooms.endNight(players[0].client), { ok: true });
  assert.equal(tv.view?.nightEnded, true);
  assert.ok("error" in rooms.start(players[0].client));
});

test("held stacks and phone host identity survive a version 1 restore", async () => {
  let saved: SavedRoom | null = null;
  const store: RoomStore = {
    async load() {
      return saved ? [structuredClone(saved)] : [];
    },
    async save(room) {
      saved = structuredClone(room);
    },
    async delete() {},
    async loadBans() {
      return [];
    },
    async saveBans() {},
  };
  const rooms = new RoomManager("http://localhost:4173", store);
  const room = rooms.create(false, true);
  rooms.adminSetConfig(room.id, {
    paused: false,
    locked: false,
    autoDeal: false,
    turnSeconds: 35,
    startingStack: 1500,
  });
  const key = new URL(rooms.tableUrl(room)).searchParams.get("key")!;
  const hostPhone = socket();
  const joined = rooms.joinPlayer(hostPhone.client, room.id, "Alex");
  assert.deepEqual(rooms.claimHost(hostPhone.client, key), { ok: true });
  room.heldStacks[hostPhone.client.data.playerId] = 1234;
  rooms.send(room);
  assert.equal(await rooms.drain(), true);
  const recovered = new RoomManager("http://localhost:4173", store);
  await recovered.restore();
  const restored = recovered.get(room.id)!;
  assert.equal(restored.heldStacks[hostPhone.client.data.playerId], 1234);
  const reconnect = socket();
  assert.equal(
    recovered.joinPlayer(reconnect.client, room.id, "Alex", joined.token).ok,
    true,
  );
  assert.equal(reconnect.view?.isHost, true);
  assert.deepEqual(recovered.setDisplay(reconnect.client, ["poker"]), {
    ok: true,
  });
});
