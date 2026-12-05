import assert from "node:assert/strict";
import test from "node:test";
import {
  decideBotAction,
  type BotDecisionState,
} from "../server/bot-decision.js";
import { PokerGame } from "../server/game.js";
import type { Card } from "../shared/types.js";

const card = (rank: string, suit: Card["suit"]): Card => ({
  rank,
  suit,
  value: "23456789TJQKA".indexOf(rank) + 2,
});

function state(overrides: Partial<BotDecisionState> = {}): BotDecisionState {
  return {
    id: "b",
    hole: [card("A", "♠"), card("A", "♥")],
    board: [],
    phase: "preflop",
    seat: 2,
    dealer: 0,
    playerCount: 3,
    stack: 1000,
    bet: 0,
    pot: 60,
    bigBlind: 20,
    legal: {
      toCall: 20,
      canCheck: false,
      canRaise: true,
      minTotal: 40,
      maxTotal: 1000,
    },
    ...overrides,
  };
}

test("strong preflop hands value raise; weak hands fold to a high price", () => {
  const strong = decideBotAction(state(), () => 0);
  assert.equal(strong.type, "raise");
  assert.ok(strong.total! > 40);
  const weak = state({
    hole: [card("7", "♠"), card("2", "♥")],
    legal: {
      toCall: 200,
      canCheck: false,
      canRaise: true,
      minTotal: 400,
      maxTotal: 1000,
    },
  });
  assert.deepEqual(
    decideBotAction(weak, () => 0),
    { type: "fold" },
  );
});

test("made postflop hands raise and draws call an affordable bet", () => {
  const board = [card("K", "♠"), card("8", "♥"), card("2", "♣")];
  assert.equal(
    decideBotAction(
      state({ phase: "flop", board, hole: [card("K", "♥"), card("K", "♦")] }),
      () => 0,
    ).type,
    "raise",
  );
  const draw = state({
    phase: "flop",
    board: [card("K", "♠"), card("8", "♠"), card("2", "♥")],
    hole: [card("Q", "♠"), card("J", "♠")],
    legal: {
      toCall: 10,
      canCheck: false,
      canRaise: false,
      minTotal: 40,
      maxTotal: 1000,
    },
  });
  assert.deepEqual(decideBotAction(draw), { type: "call" });
  assert.deepEqual(
    decideBotAction({ ...draw, legal: { ...draw.legal, toCall: 700 } }),
    { type: "fold" },
  );
});

test("a hole card that improves the river board counts as a made hand", () => {
  const river = [
    card("K", "♠"),
    card("9", "♠"),
    card("7", "♠"),
    card("4", "♠"),
    card("2", "♠"),
  ];
  assert.equal(
    decideBotAction(
      state({
        phase: "river",
        board: river,
        hole: [card("A", "♠"), card("3", "♥")],
      }),
      () => 0,
    ).type,
    "raise",
  );
  assert.deepEqual(
    decideBotAction(
      state({
        phase: "river",
        board: river,
        hole: [card("A", "♥"), card("3", "♥")],
        legal: {
          toCall: 300,
          canCheck: false,
          canRaise: true,
          minTotal: 600,
          maxTotal: 1000,
        },
      }),
      () => 0,
    ),
    { type: "fold" },
  );
});

test("styles stay stable, bluffs are selective, and raises respect all-in bounds", () => {
  const marginal = state({
    id: "b",
    hole: [card("Q", "♠"), card("9", "♥")],
    legal: {
      toCall: 0,
      canCheck: true,
      canRaise: true,
      minTotal: 20,
      maxTotal: 1000,
    },
  });
  assert.equal(decideBotAction(marginal, () => 0).type, "raise");
  assert.deepEqual(
    decideBotAction(marginal, () => 0.99),
    { type: "check" },
  );
  const tight = state({ ...marginal, id: "c" });
  assert.deepEqual(
    decideBotAction(tight, () => 0.05),
    { type: "check" },
  );
  const short = state({
    stack: 45,
    legal: {
      toCall: 20,
      canCheck: false,
      canRaise: true,
      minTotal: 45,
      maxTotal: 45,
    },
  });
  assert.deepEqual(
    decideBotAction(short, () => 0),
    { type: "raise", total: 45 },
  );
  let roll = 0;
  const bounded = decideBotAction(
    state({
      legal: {
        toCall: 20,
        canCheck: false,
        canRaise: true,
        minTotal: 85,
        maxTotal: 110,
      },
    }),
    () => (roll++ === 0 ? 0 : 0.99),
  );
  assert.equal(bounded.type, "raise");
  assert.ok(bounded.total! >= 85 && bounded.total! <= 110);
});

test("bots complete hands through PokerGame.act without illegal actions or lost chips", () => {
  for (let simulation = 0; simulation < 12; simulation++) {
    const game = new PokerGame(
      Array.from({ length: 4 }, (_, i) => ({
        id: `bot-${i}`,
        name: `Bot ${i}`,
      })),
    );
    const initial = game.players.reduce((sum, player) => sum + player.stack, 0);
    let completed = 0;
    for (let step = 0; step < 500 && completed < 3; step++) {
      if (game.phase === "waiting" || game.phase === "showdown") {
        if (game.phase === "showdown") completed++;
        if (completed < 3) game.startHand();
        continue;
      }
      if (game.phase === "gameover") break;
      const actor = game.players[game.turn];
      const legal = game.legalActions();
      assert.ok(legal);
      const action = decideBotAction(
        {
          id: actor.id,
          hole: actor.cards,
          board: game.board,
          phase: game.phase,
          seat: actor.seat,
          dealer: game.dealer,
          playerCount: game.players.length,
          stack: actor.stack,
          bet: actor.bet,
          pot: game.pot,
          bigBlind: game.bigBlind,
          legal,
        },
        () => ((step * 37 + simulation * 13) % 100) / 100,
      );
      assert.equal(game.act(game.turn, action.type, action.total), true);
      assert.equal(
        game.players.reduce((sum, player) => sum + player.stack, 0) +
          (game.phase === "showdown" ? 0 : game.pot),
        initial,
      );
    }
    assert.ok(completed >= 3);
  }
});
