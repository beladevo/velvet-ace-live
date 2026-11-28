import { randomInt, randomUUID } from "node:crypto";
import type {
  BackgammonView,
  BoardKind,
  BoardSessionView,
  CheckersView,
} from "../shared/types.js";

export interface BoardSession extends BoardSessionView {
  players: [string | null, string | null];
}

export function newBoard(kind: BoardKind, playerId: string): BoardSession {
  const session: BoardSession = {
    id: randomUUID(),
    kind,
    players: [playerId, null],
    turn: 0,
    winner: null,
  };
  if (kind === "checkers") {
    const squares = Array(64).fill(0) as number[];
    for (let row = 0; row < 8; row++)
      for (let col = 0; col < 8; col++)
        if ((row + col) % 2 && row < 3) squares[row * 8 + col] = -1;
        else if ((row + col) % 2 && row > 4) squares[row * 8 + col] = 1;
    session.checkers = { squares, forcedFrom: null };
  } else {
    const points = Array(24).fill(0) as number[];
    points[23] = 2;
    points[12] = 5;
    points[7] = 3;
    points[5] = 5;
    points[0] = -2;
    points[11] = -5;
    points[16] = -3;
    points[18] = -5;
    session.backgammon = {
      points,
      bar: [0, 0],
      off: [0, 0],
      dice: [],
      rolled: false,
    };
  }
  return session;
}

const sign = (side: 0 | 1) => (side === 0 ? 1 : -1);
const row = (square: number) => Math.floor(square / 8);
const col = (square: number) => square % 8;
function checkersMoves(
  state: CheckersView,
  side: 0 | 1,
  from: number,
  capturesOnly = false,
) {
  const piece = state.squares[from];
  if (Math.sign(piece) !== sign(side)) return [];
  const directions = Math.abs(piece) === 2 ? [-1, 1] : [side === 0 ? -1 : 1];
  const moves: { to: number; jumped: number | null }[] = [];
  for (const dr of directions)
    for (const dc of [-1, 1]) {
      const nearRow = row(from) + dr,
        nearCol = col(from) + dc;
      if (nearRow < 0 || nearRow > 7 || nearCol < 0 || nearCol > 7) continue;
      const near = nearRow * 8 + nearCol;
      if (!capturesOnly && state.squares[near] === 0)
        moves.push({ to: near, jumped: null });
      const farRow = nearRow + dr,
        farCol = nearCol + dc;
      if (farRow < 0 || farRow > 7 || farCol < 0 || farCol > 7) continue;
      const far = farRow * 8 + farCol;
      if (
        Math.sign(state.squares[near]) === -sign(side) &&
        state.squares[far] === 0
      )
        moves.push({ to: far, jumped: near });
    }
  return moves;
}
function hasCapture(state: CheckersView, side: 0 | 1) {
  return state.squares.some(
    (piece, index) =>
      Math.sign(piece) === sign(side) &&
      checkersMoves(state, side, index, true).length > 0,
  );
}
export function moveCheckers(
  session: BoardSession,
  side: 0 | 1,
  from: number,
  to: number,
): boolean {
  const state = session.checkers;
  if (
    !state ||
    session.turn !== side ||
    session.winner !== null ||
    !session.players[1] ||
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    from > 63 ||
    to < 0 ||
    to > 63
  )
    return false;
  if (state.forcedFrom !== null && state.forcedFrom !== from) return false;
  const captureRequired = hasCapture(state, side);
  const move = checkersMoves(state, side, from, captureRequired).find(
    (candidate) =>
      candidate.to === to && (!captureRequired || candidate.jumped !== null),
  );
  if (!move) return false;
  const piece = state.squares[from];
  state.squares[from] = 0;
  state.squares[to] = row(to) === (side === 0 ? 0 : 7) ? 2 * sign(side) : piece;
  if (move.jumped !== null) state.squares[move.jumped] = 0;
  const promoted = Math.abs(piece) === 1 && Math.abs(state.squares[to]) === 2;
  if (
    move.jumped !== null &&
    !promoted &&
    checkersMoves(state, side, to, true).length
  ) {
    state.forcedFrom = to;
    return true;
  }
  state.forcedFrom = null;
  const opponent = (1 - side) as 0 | 1;
  session.turn = opponent;
  const opponentMustCapture = hasCapture(state, opponent);
  if (
    !state.squares.some(
      (value, index) =>
        Math.sign(value) === sign(opponent) &&
        checkersMoves(state, opponent, index, opponentMustCapture).some(
          (next) => !opponentMustCapture || next.jumped !== null,
        ),
    )
  )
    session.winner = side;
  return true;
}

type BgMove = { from: number; to: number; die: number };
function rawBackgammonMoves(state: BackgammonView, side: 0 | 1): BgMove[] {
  const result: BgMove[] = [];
  const dice = [...new Set(state.dice)];
  const step = side === 0 ? -1 : 1;
  const own = (point: number) => state.points[point] * sign(side) > 0;
  const blocked = (point: number) => state.points[point] * sign(side) < -1;
  const home = (point: number) => (side === 0 ? point <= 5 : point >= 18);
  const canBear =
    state.bar[side] === 0 &&
    state.points.every(
      (count, point) => count * sign(side) <= 0 || home(point),
    );
  for (const die of dice) {
    const froms = state.bar[side]
      ? [-1]
      : state.points.map((_, point) => point).filter(own);
    for (const from of froms) {
      const to =
        from === -1 ? (side === 0 ? 24 - die : die - 1) : from + step * die;
      if (to >= 0 && to < 24) {
        if (!blocked(to)) result.push({ from, to, die });
      } else if (from !== -1 && canBear) {
        const exact = side === 0 ? from + 1 === die : 24 - from === die;
        const farther = state.points.some(
          (count, point) =>
            count * sign(side) > 0 &&
            (side === 0 ? point > from : point < from),
        );
        if (exact || !farther) result.push({ from, to: 24, die });
      }
    }
  }
  return result;
}
function applyBackgammonMove(state: BackgammonView, side: 0 | 1, move: BgMove) {
  if (move.from === -1) state.bar[side]--;
  else state.points[move.from] -= sign(side);
  if (move.to === 24) state.off[side]++;
  else {
    if (state.points[move.to] === -sign(side)) {
      state.points[move.to] = 0;
      state.bar[(1 - side) as 0 | 1]++;
    }
    state.points[move.to] += sign(side);
  }
  state.dice.splice(state.dice.indexOf(move.die), 1);
}
function maxMoveCount(state: BackgammonView, side: 0 | 1): number {
  if (!state.dice.length) return 0;
  let best = 0;
  for (const move of rawBackgammonMoves(state, side)) {
    const next = structuredClone(state);
    applyBackgammonMove(next, side, move);
    best = Math.max(best, 1 + maxMoveCount(next, side));
  }
  return best;
}
export function rollBackgammon(session: BoardSession, side: 0 | 1): boolean {
  const state = session.backgammon;
  if (
    !state ||
    session.turn !== side ||
    session.winner !== null ||
    !session.players[1] ||
    state.rolled
  )
    return false;
  const first = randomInt(1, 7),
    second = randomInt(1, 7);
  state.dice =
    first === second ? [first, first, first, first] : [first, second];
  state.rolled = true;
  if (maxMoveCount(state, side) === 0) {
    state.dice = [];
    state.rolled = false;
    session.turn = (1 - side) as 0 | 1;
  }
  return true;
}
export function moveBackgammon(
  session: BoardSession,
  side: 0 | 1,
  from: number,
  to: number,
  die: number,
): boolean {
  const state = session.backgammon;
  if (
    !state ||
    session.turn !== side ||
    session.winner !== null ||
    !state.rolled ||
    !session.players[1] ||
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    !Number.isInteger(die)
  )
    return false;
  const best = maxMoveCount(state, side);
  const moves = rawBackgammonMoves(state, side);
  const highestDie = Math.max(...state.dice);
  const legal = moves.find(
    (move) =>
      move.from === from &&
      move.to === to &&
      move.die === die &&
      (best > 1 ||
        state.dice.length === 1 ||
        move.die === highestDie ||
        !moves.some((candidate) => candidate.die === highestDie)) &&
      (() => {
        const next = structuredClone(state);
        applyBackgammonMove(next, side, move);
        return 1 + maxMoveCount(next, side) === best;
      })(),
  );
  if (!legal) return false;
  applyBackgammonMove(state, side, legal);
  if (state.off[side] === 15) session.winner = side;
  else if (!state.dice.length || maxMoveCount(state, side) === 0) {
    state.dice = [];
    state.rolled = false;
    session.turn = (1 - side) as 0 | 1;
  }
  return true;
}
