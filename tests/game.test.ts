import test from "node:test";
import assert from "node:assert/strict";
import { PokerGame } from "../server/game.js";
import { evaluate, freshDeck } from "../server/cards.js";
import { createFlopInsight, insightKey } from "../server/insight.js";

const seats = (n = 4) =>
  Array.from({ length: n }, (_, index) => ({
    id: `player-${index}`,
    name: `Player ${index}`,
  }));
const c = (rank, suit) => ({
  rank,
  suit,
  value: "23456789TJQKA".indexOf(rank) + 2,
});

test("deck is unique and hand ranks cover the wheel", () => {
  const deck = freshDeck();
  assert.equal(deck.length, 52);
  assert.equal(
    new Set(deck.map((card) => `${card.rank}${card.suit}`)).size,
    52,
  );
  assert.deepEqual(
    evaluate([c("A", "♠"), c("2", "♥"), c("3", "♣"), c("4", "♦"), c("5", "♠")])
      .score,
    [4, 5],
  );
});

test("private cards never enter the table or another player snapshot", () => {
  const game = new PokerGame(seats(3));
  game.startHand();
  const table = game.snapshot();
  const viewer = game.snapshot("player-0");
  assert.ok(table.players.every((player) => player.cards === null));
  assert.equal(viewer.players[0].cards.length, 2);
  assert.ok(viewer.players.slice(1).every((player) => player.cards === null));
});

test("flop insight is stable and ignores opponents' dealt cards", () => {
  const game = new PokerGame(seats(2));
  game.startHand();
  game.phase = "flop";
  game.board = [c("Q", "♠"), c("8", "♠"), c("2", "♥")];
  game.players[0].cards = [c("Q", "♥"), c("A", "♠")];
  const view = game.snapshot("player-0");
  const insight = createFlopInsight(view, "player-0");
  assert.equal(insight?.hand, "One pair");
  assert.ok(insight!.winOrTiePercent >= 0 && insight!.winOrTiePercent <= 100);
  game.players[1].cards = [c("Q", "♦"), c("Q", "♣")];
  assert.deepEqual(
    createFlopInsight(game.snapshot("player-0"), "player-0"),
    insight,
  );
  assert.equal(createFlopInsight(game.snapshot(), "player-0"), null);
  const activeKey = insightKey(game.snapshot("player-0"), "player-0");
  game.players[0].folded = true;
  assert.notEqual(insightKey(game.snapshot("player-0"), "player-0"), activeKey);
  assert.equal(createFlopInsight(game.snapshot("player-0"), "player-0"), null);
});

test("a pair is highlighted only with its winner announcement", () => {
  const game = new PokerGame(seats(2));
  game.startHand();
  game.phase = "flop";
  game.board = [c("2", "♣"), c("K", "♥"), c("9", "♠")];
  game.players[0].cards = [c("2", "♦"), c("A", "♠")];
  game.players[1].cards = [c("Q", "♥"), c("J", "♦")];
  assert.deepEqual(game.snapshot("player-0").winners, []);
  game.board.push(c("7", "♣"), c("4", "♠"));
  for (const player of game.players) player.contributed = 20;
  game.pot = 40;
  game.showdown();
  const winner = game.snapshot().winners[0];
  assert.equal(winner.name, "One pair");
  assert.deepEqual(
    winner.highlightCards?.map((card) => `${card.rank}${card.suit}`).sort(),
    ["2♣", "2♦"].sort(),
  );
});

test("uncontested hands stay mucked unless the winner chooses Show", () => {
  const game = new PokerGame(seats(2));
  game.startHand();
  assert.equal(game.turn, 0);
  game.act(0, "fold");
  assert.equal(game.phase, "showdown");
  assert.ok(game.snapshot().players.every((player) => player.cards === null));
  assert.equal(game.snapshot("player-1").canShow, true);
  assert.equal(game.muckUncontested("player-1"), true);
  assert.equal(game.snapshot("player-1").canShow, false);
  assert.equal(game.showUncontested("player-1"), false);
});

test("showdown reveals live hands and identifies the winning five cards", () => {
  const game = new PokerGame(seats(3));
  game.startHand();
  game.board = [
    c("K", "♣"),
    c("5", "♥"),
    c("6", "♥"),
    c("5", "♠"),
    c("Q", "♥"),
  ];
  game.players[0].cards = [c("K", "♥"), c("K", "♠")];
  game.players[1].cards = [c("A", "♣"), c("A", "♠")];
  game.players[2].cards = [c("2", "♣"), c("3", "♣")];
  game.players[2].folded = true;
  for (const player of game.players) player.contributed = 20;
  game.pot = 60;
  game.showdown();
  const view = game.snapshot();
  assert.equal(view.winners[0].name, "Full house");
  assert.deepEqual(
    view.winners[0].bestCards?.map((card) => `${card.rank}${card.suit}`).sort(),
    ["K♥", "K♠", "K♣", "5♥", "5♠"].sort(),
  );
  assert.equal(view.players[0].cards?.length, 2);
  assert.equal(view.players[1].cards?.length, 2);
  assert.equal(view.players[2].cards, null);
});

test("straight and flush evaluations retain their exact five cards", () => {
  const straight = evaluate([
    c("A", "♣"),
    c("2", "♦"),
    c("3", "♣"),
    c("4", "♥"),
    c("5", "♠"),
    c("K", "♦"),
    c("Q", "♥"),
  ]);
  assert.equal(straight.name, "Straight");
  assert.deepEqual(
    straight.cards.map((card) => card.value).sort((a, b) => a - b),
    [2, 3, 4, 5, 14],
  );
  const flush = evaluate([
    c("A", "♠"),
    c("J", "♠"),
    c("8", "♠"),
    c("4", "♠"),
    c("2", "♠"),
    c("K", "♥"),
    c("Q", "♦"),
  ]);
  assert.equal(flush.name, "Flush");
  assert.ok(flush.cards.every((card) => card.suit === "♠"));
  assert.equal(flush.madeCards.length, 5);
  assert.equal(straight.madeCards.length, 5);
});

test("random legal games conserve all chips", () => {
  for (let simulation = 0; simulation < 40; simulation++) {
    const game = new PokerGame(seats(2 + (simulation % 5)));
    game.startHand();
    const total = game.players.length * 1500;
    for (let step = 0; step < 400; step++) {
      assert.equal(
        game.players.reduce((sum, player) => sum + player.stack, 0) +
          (game.phase === "showdown" || game.phase === "gameover"
            ? 0
            : game.pot),
        total,
      );
      if (game.phase === "gameover") break;
      if (game.phase === "showdown") {
        game.startHand();
        continue;
      }
      const legal = game.legalActions();
      assert.ok(legal, `Expected an action during ${game.phase}`);
      const roll = Math.random();
      if (roll < 0.12 && legal.toCall) game.act(game.turn, "fold");
      else if (roll < 0.36 && legal.canRaise)
        game.act(
          game.turn,
          "raise",
          Math.min(legal.maxTotal, legal.minTotal + 20),
        );
      else game.act(game.turn, legal.canCheck ? "check" : "call");
    }
  }
});
