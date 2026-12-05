import assert from "node:assert/strict";
import test from "node:test";
import { assertConserved, settle } from "../server/ledger.js";

test("settlement is deterministic, balanced, and uses at most n−1 transfers", () => {
  const rows = [
    { id: "a", name: "Avi", boughtIn: 2000, stack: 800 },
    { id: "b", name: "Dana", boughtIn: 1000, stack: 2200 },
    { id: "c", name: "Chen", boughtIn: 500, stack: 500 },
  ];
  const first = settle(rows, { chips: 100, amount: 10, currency: "₪" });
  assert.deepEqual(
    first,
    settle(rows, { chips: 100, amount: 10, currency: "₪" }),
  );
  assert.deepEqual(first, [
    { from: "a", to: "b", chips: 1200, moneyMinor: 12000 },
  ]);
  assert.ok(first.length <= rows.length - 1);
  assert.equal(
    first.reduce((sum, transfer) => sum + transfer.chips, 0),
    1200,
  );
});

test("largest-remainder rounding balances fractional reference money to zero", () => {
  const rows = [
    { id: "a", name: "A", boughtIn: 1, stack: 0 },
    { id: "b", name: "B", boughtIn: 1, stack: 0 },
    { id: "c", name: "C", boughtIn: 1, stack: 3 },
  ];
  const transfers = settle(rows, { chips: 3, amount: 0.01, currency: "₪" });
  assert.ok(transfers.length <= rows.length - 1);
  assert.equal(
    transfers.reduce((sum, transfer) => sum + transfer.moneyMinor, 0),
    1,
  );
  assert.deepEqual(
    transfers.map((transfer) => transfer.moneyMinor),
    [1, 0],
  );
});

test("chip conservation includes the pot only during a hand", () => {
  assert.doesNotThrow(() =>
    assertConserved({
      boughtIn: [1000, 500],
      activeStacks: [600],
      parkedStacks: [300],
      finalStacks: [400],
      pot: 200,
      inHand: true,
    }),
  );
  assert.doesNotThrow(() =>
    assertConserved({
      boughtIn: [1000, 500],
      activeStacks: [800],
      parkedStacks: [300],
      finalStacks: [400],
      pot: 0,
      inHand: false,
    }),
  );
  assert.throws(() =>
    assertConserved({
      boughtIn: [1000],
      activeStacks: [800],
      parkedStacks: [],
      finalStacks: [],
      pot: 200,
      inHand: false,
    }),
  );
});
