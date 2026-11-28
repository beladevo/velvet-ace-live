import assert from "node:assert/strict";
import test from "node:test";
import type { Socket } from "socket.io";
import {
  newBoard,
  moveBackgammon,
  moveCheckers,
  rollBackgammon,
} from "../server/board-games.js";
import { RoomManager } from "../server/rooms.js";

test("checkers requires captures and continues a jump", () => {
  const game = newBoard("checkers", "a");
  game.players[1] = "b";
  const board = game.checkers!;
  board.squares.fill(0);
  board.squares[42] = 1;
  board.squares[33] = -1;
  board.squares[17] = -1;
  assert.equal(moveCheckers(game, 0, 42, 35), false);
  assert.equal(moveCheckers(game, 0, 42, 24), true);
  assert.equal(board.forcedFrom, 24);
  assert.equal(game.turn, 0);
  assert.equal(moveCheckers(game, 0, 24, 10), true);
  assert.equal(board.squares[17], 0);
  assert.equal(game.winner, 0);
});

test("backgammon enforces bar entry, dice, and bearing off", () => {
  const game = newBoard("backgammon", "a");
  game.players[1] = "b";
  const state = game.backgammon!;
  state.points.fill(0);
  state.bar = [1, 0];
  state.off = [14, 0];
  state.points[23] = -2;
  state.points[22] = -2;
  state.dice = [1, 2];
  state.rolled = true;
  assert.equal(moveBackgammon(game, 0, 5, 4, 1), false);
  assert.equal(moveBackgammon(game, 0, -1, 23, 1), false);
  assert.equal(moveBackgammon(game, 0, -1, 22, 2), false);
  state.points[22] = 0;
  assert.equal(moveBackgammon(game, 0, -1, 22, 2), true);
  assert.equal(state.bar[0], 0);
  assert.equal(state.off[0], 14);
});

test("backgammon hits a blot and bears off only from home", () => {
  const game = newBoard("backgammon", "a");
  game.players[1] = "b";
  const state = game.backgammon!;
  state.points.fill(0);
  state.points[5] = 1;
  state.points[4] = -1;
  state.off = [14, 14];
  state.dice = [1];
  state.rolled = true;
  assert.equal(moveBackgammon(game, 0, 5, 4, 1), true);
  assert.equal(state.bar[1], 1);
  assert.equal(state.points[4], 1);
  game.turn = 0;
  state.dice = [5];
  state.rolled = true;
  assert.equal(moveBackgammon(game, 0, 4, 24, 5), true);
  assert.equal(game.winner, 0);
});

test("game night keeps the TV public and validates game membership", () => {
  const views = new Map<string, unknown>();
  const fakeSocket = (id: string) =>
    ({
      id,
      data: {},
      join() {},
      leave() {},
      emit(event: string, value: unknown) {
        if (event === "room:state") views.set(id, value);
      },
    }) as unknown as Socket;
  const rooms = new RoomManager("http://localhost:4173");
  const room = rooms.create(false, true);
  const host = fakeSocket("host"),
    alice = fakeSocket("alice"),
    bob = fakeSocket("bob"),
    stranger = fakeSocket("stranger");
  const key = new URL(rooms.tableUrl(room)).searchParams.get("key");
  assert.deepEqual(rooms.bindHost(host, room.id, key), { ok: true });
  assert.equal(rooms.joinPlayer(alice, room.id, "Alice").ok, true);
  assert.equal(rooms.joinPlayer(bob, room.id, "Bob").ok, true);
  assert.equal(room.game, null);
  const created = rooms.createBoard(alice, "checkers");
  assert.equal(created.ok, true);
  assert.equal(rooms.joinBoard(bob, created.id).ok, true);
  assert.equal(
    rooms.boardAction(stranger, created.id, "move", 42, 33, 0).error,
    "This move is unavailable.",
  );
  assert.equal(
    rooms.setDisplay(alice, [created.id]).error,
    "Choose one or two games to show.",
  );
  assert.deepEqual(rooms.setDisplay(host, ["poker", created.id]), { ok: true });
  assert.equal((views.get("host") as { game: unknown }).game, null);
  assert.equal(rooms.joinPoker(alice).error, "Finish your board game first.");
  assert.equal(rollBackgammon(newBoard("backgammon", "solo"), 0), false);
});
