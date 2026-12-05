export type Suit = "♠" | "♥" | "♦" | "♣";
export interface Card {
  suit: Suit;
  rank: string;
  value: number;
}
export type Phase =
  "waiting" | "preflop" | "flop" | "turn" | "river" | "showdown" | "gameover";
export type ActionType = "fold" | "check" | "call" | "raise";
export interface LegalActions {
  toCall: number;
  canCheck: boolean;
  canRaise: boolean;
  minTotal: number;
  maxTotal: number;
}
export interface PlayerView {
  id: string;
  name: string;
  seat: number;
  stack: number;
  bet: number;
  folded: boolean;
  lastAction: string;
  cardCount: number;
  cards: Card[] | null;
  mucked: boolean;
}
export interface HistoryEntry {
  message: string;
  kind: string;
}
export interface Winner {
  seat: number;
  amount: number;
  name: string;
  bestCards?: Card[];
  highlightCards?: Card[];
}
export interface GameView {
  phase: Phase;
  hand: number;
  board: Card[];
  pot: number;
  dealer: number;
  turn: number;
  currentBet: number;
  winners: Winner[];
  history: HistoryEntry[];
  players: PlayerView[];
  legal: LegalActions | null;
  canShow: boolean;
}
export interface FlopInsight {
  hand: string;
  explanation: string;
  winOrTiePercent: number;
  opponents: number;
}
export interface RosterView {
  id: string;
  name: string;
  connected: boolean;
  seat: number;
  avatar: number;
  bot?: boolean;
}
export type SocialKind = "chat" | "reaction";
export interface SocialEvent {
  id: string;
  playerId: string;
  name: string;
  seat: number;
  kind: SocialKind;
  content: string;
  createdAt: number;
}
export interface RoomView {
  code: string;
  paused: boolean;
  startingStack: number;
  role: "host" | "player";
  playerId: string | null;
  roster: RosterView[];
  social: SocialEvent[];
  joinUrl: string;
  game: GameView | null;
  insight: FlopInsight | null;
  deadline: number | null;
  autoDealAt: number | null;
  gameNight?: boolean;
  pokerPlayers?: string[];
  boards?: BoardSessionView[];
  display?: string[];
  isHost?: boolean;
  nightEnded?: boolean;
  ledger?: LedgerView;
}
export interface LedgerValue {
  chips: number;
  amount: number;
  currency: string;
}
export interface LedgerConfig {
  enabled: boolean;
  minBuyIn: number;
  maxBuyIn: number;
  value: LedgerValue | null;
  approvalRequired: boolean;
}
export const DEFAULT_LEDGER_CONFIG: LedgerConfig = {
  enabled: true,
  minBuyIn: 500,
  maxBuyIn: 3000,
  value: null,
  approvalRequired: false,
};
export interface LedgerRow {
  id: string;
  name: string;
  boughtIn: number;
  stack: number;
  netChips: number;
  moneyMinor: number | null;
  rebuys: number;
  final: boolean;
}
export interface LedgerTransfer {
  from: string;
  to: string;
  chips: number;
  moneyMinor: number | null;
}
export interface LedgerRequestView {
  id: string;
  playerId: string;
  name: string;
  kind: "top-up" | "rebuy";
  amount: number;
  status: "pending" | "approved";
}
export interface LedgerView {
  config: LedgerConfig;
  rows: LedgerRow[];
  transfers: LedgerTransfer[];
  requests: LedgerRequestView[];
  closed: boolean;
  status: string | null;
  note: string | null;
}
export type Result = { ok: true } | { error: string };

export type BoardKind = "checkers" | "backgammon";
export interface CheckersView {
  squares: number[];
  forcedFrom: number | null;
}
export interface BackgammonView {
  points: number[];
  bar: [number, number];
  off: [number, number];
  dice: number[];
  rolled: boolean;
}
export interface BoardSessionView {
  id: string;
  kind: BoardKind;
  players: [string | null, string | null];
  turn: 0 | 1;
  winner: 0 | 1 | null;
  checkers?: CheckersView;
  backgammon?: BackgammonView;
}
