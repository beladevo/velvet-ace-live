import type { ActionType, Card, LegalActions, Phase } from "../shared/types.js";
import { compareHands, evaluate } from "./cards.js";

export interface BotDecisionState {
  id: string;
  hole: Card[];
  board: Card[];
  phase: Phase;
  seat: number;
  dealer: number;
  playerCount: number;
  stack: number;
  bet: number;
  pot: number;
  bigBlind: number;
  legal: LegalActions;
}

export interface BotDecision {
  type: ActionType;
  total?: number;
}

const styles = [
  { value: 0.72, aggression: 0.55, bluff: 0.025, price: 1.3, size: 0.55 },
  { value: 0.62, aggression: 0.78, bluff: 0.075, price: 1.12, size: 0.8 },
  { value: 0.56, aggression: 0.9, bluff: 0.12, price: 1.05, size: 1.1 },
] as const;

function styleFor(id: string) {
  let hash = 0;
  for (const character of id)
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return styles[hash % styles.length];
}

function preflopStrength(hole: Card[], late: boolean): number {
  const [a, b] = hole;
  if (!a || !b) return 0;
  const high = Math.max(a.value, b.value);
  const low = Math.min(a.value, b.value);
  if (high === low) return Math.min(0.98, 0.49 + high * 0.035);
  const gap = high - low;
  return Math.min(
    0.88,
    Math.max(
      0.08,
      0.09 +
        high * 0.025 +
        low * 0.012 +
        (a.suit === b.suit ? 0.09 : 0) +
        (gap <= 2 ? 0.07 : 0) -
        Math.max(0, gap - 3) * 0.025 +
        (late ? 0.055 : 0),
    ),
  );
}

function hasDraw(hole: Card[], board: Card[]): boolean {
  if (board.length >= 5) return false;
  const cards = [...hole, ...board];
  if (
    hole.some(
      (card) => cards.filter((other) => other.suit === card.suit).length >= 4,
    )
  )
    return true;
  const values = new Set(cards.map((card) => card.value));
  if (values.has(14)) values.add(1);
  for (let low = 1; low <= 10; low++) {
    const run = Array.from({ length: 5 }, (_, index) => low + index);
    if (
      run.filter((value) => values.has(value)).length === 4 &&
      hole.some(
        (card) =>
          run.includes(card.value) || (card.value === 14 && run.includes(1)),
      )
    )
      return true;
  }
  return false;
}

function strength(state: BotDecisionState): number {
  const late =
    (state.seat - state.dealer + state.playerCount) % state.playerCount >=
    Math.ceil(state.playerCount / 2);
  const starting = preflopStrength(state.hole, late);
  if (state.phase === "preflop" || state.board.length < 3) return starting;
  const result = evaluate([...state.hole, ...state.board]);
  const boardHand = state.board.length === 5 ? evaluate(state.board) : null;
  const category = result.score[0];
  const usesHole = result.cards.some((card) => state.hole.includes(card));
  if (!usesHole || (boardHand && compareHands(result, boardHand) <= 0))
    return Math.max(0.2, starting * 0.55);
  if (category >= 4) return 0.95;
  if (category === 3) return 0.9;
  if (category === 2) return 0.79;
  if (category === 1) {
    const topPair = Math.max(...state.board.map((card) => card.value));
    return result.score[1] >= topPair ? 0.67 : 0.43;
  }
  return hasDraw(state.hole, state.board) ? 0.48 : starting * 0.42;
}

export function decideBotAction(
  state: BotDecisionState,
  random: () => number = Math.random,
): BotDecision {
  const { legal } = state;
  const style = styleFor(state.id);
  const hand = strength(state);
  const price = legal.toCall / Math.max(1, state.pot + legal.toCall);
  const pressure = legal.toCall / Math.max(1, state.stack);
  const canContinue =
    legal.canCheck ||
    (hand >= price * style.price + 0.08 &&
      (pressure < 0.7 || hand >= 0.78 || legal.toCall <= state.bigBlind));
  if (!canContinue) return { type: "fold" };

  if (legal.canRaise && state.stack > legal.toCall) {
    const value = hand >= style.value && random() < style.aggression;
    const bluff =
      !value &&
      hand < style.value &&
      hand >= 0.17 &&
      legal.toCall <= Math.max(state.bigBlind, state.pot * 0.25) &&
      state.stack > state.bigBlind * 5 &&
      random() < style.bluff;
    if (value || bluff) {
      const spread = Math.max(0, Math.min(1, random()));
      const desired =
        state.bet +
        legal.toCall +
        Math.max(
          state.bigBlind,
          Math.round(
            (state.pot + legal.toCall) * style.size * (0.8 + spread * 0.6),
          ),
        );
      return {
        type: "raise",
        total: Math.min(legal.maxTotal, Math.max(legal.minTotal, desired)),
      };
    }
  }
  return { type: legal.canCheck ? "check" : "call" };
}
