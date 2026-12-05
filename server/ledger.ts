import type {
  LedgerConfig,
  LedgerTransfer,
  LedgerValue,
} from "../shared/types.js";

export interface LedgerAccount {
  boughtIn: number;
  rebuys: number;
  finalStack: number | null;
}
export interface LedgerRequest {
  id: string;
  playerId: string;
  kind: "top-up" | "rebuy";
  amount: number;
  status: "pending" | "approved";
}
export interface LedgerState {
  config: LedgerConfig;
  accounts: Record<string, LedgerAccount>;
  requests: LedgerRequest[];
  closed: boolean;
}
export interface SettlementRow {
  id: string;
  name: string;
  boughtIn: number;
  stack: number;
}
export interface Conservation {
  boughtIn: number[];
  activeStacks: number[];
  parkedStacks: number[];
  finalStacks: number[];
  pot: number;
  inHand: boolean;
}

export function assertConserved(state: Conservation): void {
  const sum = (values: number[]) =>
    values.reduce((total, value) => total + value, 0);
  const values = [
    ...state.boughtIn,
    ...state.activeStacks,
    ...state.parkedStacks,
    ...state.finalStacks,
    state.pot,
  ];
  if (values.some((value) => !Number.isSafeInteger(value) || value < 0))
    throw new Error("Invalid chip amount");
  const held =
    sum(state.activeStacks) +
    sum(state.parkedStacks) +
    sum(state.finalStacks) +
    (state.inHand ? state.pot : 0);
  if (sum(state.boughtIn) !== held)
    throw new Error(
      `Chip conservation failed: ${sum(state.boughtIn)} bought in, ${held} held`,
    );
}

export function moneyMinor(chips: number, value: LedgerValue): number {
  return Math.round((chips * Math.round(value.amount * 100)) / value.chips);
}

export function settle(
  rows: SettlementRow[],
  value: LedgerValue | null = null,
): LedgerTransfer[] {
  const net = rows.map((row) => ({
    id: row.id,
    chips: row.stack - row.boughtIn,
  }));
  if (net.reduce((sum, row) => sum + row.chips, 0) !== 0)
    throw new Error("Settlement chips must balance");
  const order = (
    a: { id: string; chips: number },
    b: { id: string; chips: number },
  ) => b.chips - a.chips || a.id.localeCompare(b.id);
  const debtors = net
    .filter((row) => row.chips < 0)
    .map((row) => ({ id: row.id, chips: -row.chips }))
    .sort(order);
  const creditors = net.filter((row) => row.chips > 0).sort(order);
  const transfers: LedgerTransfer[] = [];
  while (debtors.length && creditors.length) {
    debtors.sort(order);
    creditors.sort(order);
    const debtor = debtors[0],
      creditor = creditors[0];
    const chips = Math.min(debtor.chips, creditor.chips);
    transfers.push({
      from: debtor.id,
      to: creditor.id,
      chips,
      moneyMinor: value ? 0 : null,
    });
    debtor.chips -= chips;
    creditor.chips -= chips;
    if (!debtor.chips) debtors.shift();
    if (!creditor.chips) creditors.shift();
  }
  if (value) {
    const cents = Math.round(value.amount * 100);
    const parts = transfers.map((transfer, index) => ({
      index,
      base: Math.floor((transfer.chips * cents) / value.chips),
      remainder: (transfer.chips * cents) % value.chips,
    }));
    let extra =
      Math.round(
        (transfers.reduce((sum, transfer) => sum + transfer.chips, 0) * cents) /
          value.chips,
      ) - parts.reduce((sum, part) => sum + part.base, 0);
    parts.sort((a, b) => b.remainder - a.remainder || a.index - b.index);
    for (const part of parts) {
      transfers[part.index].moneyMinor = part.base + (extra-- > 0 ? 1 : 0);
    }
  }
  return transfers;
}
