import { useEffect, useState } from "react";
import { DEFAULT_LEDGER_CONFIG } from "../shared/types";
import type { LedgerConfig, LedgerView, RoomView } from "../shared/types";

export const ledgerFooter =
  "For your own records. Velvet Ace never holds or moves money — settle up yourselves.";
const fmt = (amount: number) => amount.toLocaleString();
const cash = (minor: number, currency: string) =>
  `${minor < 0 ? "−" : ""}${currency}${(Math.abs(minor) / 100).toLocaleString(undefined, { maximumFractionDigits: 2, minimumFractionDigits: minor % 100 ? 2 : 0 })}`;
export const reference = (chips: number, config: LedgerConfig) =>
  config.value
    ? `≈ ${cash(Math.round((chips * config.value.amount * 100) / config.value.chips), config.value.currency)}`
    : null;

export function BuyInChoice({
  room,
  emit,
}: {
  room: RoomView;
  emit: (event: string, payload: object) => void;
}) {
  const config = room.ledger?.config;
  const [amount, setAmount] = useState(config?.minBuyIn ?? 500);
  useEffect(() => {
    if (config) setAmount(config.minBuyIn);
  }, [config?.minBuyIn]);
  if (
    !config?.enabled ||
    !room.playerId ||
    room.ledger?.rows.some((row) => row.id === room.playerId)
  )
    return null;
  return (
    <div className="ledger-buy-in">
      <h3>Choose your buy-in</h3>
      <label htmlFor="buy-in-amount">
        {fmt(amount)} chips {reference(amount, config)}
      </label>
      <input
        id="buy-in-amount"
        type="range"
        min={config.minBuyIn}
        max={config.maxBuyIn}
        step={1}
        value={amount}
        onChange={(event) => setAmount(Number(event.target.value))}
      />
      <div className="ledger-range">
        <span>{fmt(config.minBuyIn)}</span>
        <span>{fmt(config.maxBuyIn)}</span>
      </div>
      <button
        type="button"
        className="gold-button"
        onClick={() => emit("night:poker:join", { buyIn: amount })}
      >
        Take a seat with {fmt(amount)} chips
      </button>
    </div>
  );
}

export function LedgerPanel({
  ledger,
  closed = false,
  title = "Night ledger",
}: {
  ledger: LedgerView;
  closed?: boolean;
  title?: string;
}) {
  const currency = ledger.config.value?.currency;
  const names = new Map(ledger.rows.map((row) => [row.id, row.name]));
  return (
    <section className="ledger-panel" aria-label={title}>
      <h2>{title}</h2>
      {!closed && !ledger.closed && (
        <strong>
          {title === "Night ledger"
            ? "If the night ended now"
            : "If the table ended now"}
        </strong>
      )}
      {ledger.note && <p className="ledger-note">{ledger.note}</p>}
      {ledger.status && <p role="status">{ledger.status}</p>}
      <div className="ledger-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Player</th>
              <th>Bought in</th>
              <th>{closed || ledger.closed ? "Final stack" : "Stack"}</th>
              <th>Net</th>
              {currency && <th>≈ {currency}</th>}
            </tr>
          </thead>
          <tbody>
            {ledger.rows.map((row) => (
              <tr key={row.id}>
                <th scope="row">{row.name}</th>
                <td>
                  {fmt(row.boughtIn)}
                  {row.rebuys > 0 && (
                    <small>
                      {" "}
                      ({row.rebuys} rebuy{row.rebuys === 1 ? "" : "s"})
                    </small>
                  )}
                  {ledger.config.value && (
                    <small className="ledger-reference">
                      {reference(row.boughtIn, ledger.config)}
                    </small>
                  )}
                </td>
                <td>{fmt(row.stack)}</td>
                <td>
                  {row.netChips > 0 ? "+" : ""}
                  {fmt(row.netChips)}
                </td>
                {currency && (
                  <td>
                    {row.moneyMinor! > 0 ? "+" : ""}
                    {cash(row.moneyMinor ?? 0, currency)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Settle up</h3>
      {ledger.transfers.length ? (
        <ul>
          {ledger.transfers.map((transfer, index) => (
            <li key={`${transfer.from}-${transfer.to}-${index}`}>
              {names.get(transfer.from)} → {names.get(transfer.to)}{" "}
              {currency
                ? cash(transfer.moneyMinor ?? 0, currency)
                : `${fmt(transfer.chips)} chips`}
            </li>
          ))}
        </ul>
      ) : (
        <p>Everyone is even.</p>
      )}
      <small className="ledger-footer">{ledgerFooter}</small>
    </section>
  );
}

export function LedgerPhone({
  room,
  emit,
  openForJoin = false,
}: {
  room: RoomView;
  emit: (event: string, payload: object) => void;
  openForJoin?: boolean;
}) {
  const ledger = room.ledger;
  const own = ledger?.rows.find((row) => row.id === room.playerId);
  const [amount, setAmount] = useState(500);
  if (!ledger) return null;
  const remaining = own
    ? Math.max(0, ledger.config.maxBuyIn - own.stack)
    : ledger.config.maxBuyIn;
  const kind = own?.stack === 0 ? "rebuy" : "top-up";
  const minAmount = kind === "rebuy" ? ledger.config.minBuyIn : 1;
  const chosenAmount = Math.min(Math.max(amount, minAmount), remaining);
  const request = ledger.requests.find(
    (item) => item.playerId === room.playerId,
  );
  return (
    <details
      className="ledger-phone"
      open={
        ledger.closed || room.nightEnded || (openForJoin && !own) || undefined
      }
    >
      <summary>
        {room.gameNight ? "Night ledger" : "Table ledger"}
        {own ? ` · ${fmt(own.stack)} chips` : ""}
      </summary>
      {!own && !ledger.closed && <BuyInChoice room={room} emit={emit} />}
      {own && !own.final && !ledger.closed && (
        <div className="ledger-player-actions">
          <p>
            Bought in {fmt(own.boughtIn)} chips{" "}
            {reference(own.boughtIn, ledger.config)} · Stack {fmt(own.stack)}{" "}
            chips
          </p>
          {request ? (
            <p>
              {request.status === "pending"
                ? "Waiting for host approval"
                : "Chips will be added at the next hand"}{" "}
              · {fmt(request.amount)} chips
            </p>
          ) : (
            <>
              <label htmlFor="ledger-amount">
                {kind === "rebuy" ? "Rebuy" : "Top up"} · {fmt(chosenAmount)}{" "}
                chips {reference(chosenAmount, ledger.config)}
              </label>
              <input
                id="ledger-amount"
                type="range"
                min={minAmount}
                max={Math.max(minAmount, remaining)}
                value={Math.max(minAmount, chosenAmount)}
                onChange={(event) => setAmount(Number(event.target.value))}
                disabled={remaining < minAmount}
              />
              <button
                type="button"
                disabled={remaining < minAmount}
                onClick={() =>
                  emit("player:ledger:top-up", {
                    kind,
                    amount: chosenAmount,
                  })
                }
              >
                Request {kind === "rebuy" ? "rebuy" : "top up"}
              </button>
            </>
          )}
          <button
            type="button"
            disabled={
              !!room.game &&
              !["waiting", "showdown", "gameover"].includes(room.game.phase)
            }
            onClick={() => emit("player:ledger:finish", {})}
          >
            Finish with {fmt(own.stack)} chips
          </button>
        </div>
      )}
      <LedgerPanel
        ledger={ledger}
        title={room.gameNight ? "Night ledger" : "Table ledger"}
      />
    </details>
  );
}

export function LedgerHostControls({
  room,
  emit,
}: {
  room: RoomView;
  emit: (event: string, payload: object) => void;
}) {
  const initial = room.ledger?.config ?? {
    ...DEFAULT_LEDGER_CONFIG,
    enabled: false,
  };
  const [config, setConfig] = useState<LedgerConfig>(initial);
  const [ratioOn, setRatioOn] = useState(!!initial.value);
  const [chips, setChips] = useState(initial.value?.chips ?? 100);
  const [amount, setAmount] = useState(initial.value?.amount ?? 10);
  const [currency, setCurrency] = useState(initial.value?.currency ?? "₪");
  if (!room.isHost) return null;
  const locked = !!room.ledger?.rows.length;
  return (
    <section className="ledger-host-settings">
      <h3>Track buy-ins</h3>
      <label>
        <input
          type="checkbox"
          checked={config.enabled}
          disabled={locked}
          onChange={(event) =>
            setConfig({ ...config, enabled: event.target.checked })
          }
        />{" "}
        Track buy-ins
      </label>
      <div className="ledger-settings-grid">
        <label>
          Minimum chips
          <input
            type="number"
            min={100}
            step={50}
            value={config.minBuyIn}
            disabled={locked}
            onChange={(event) =>
              setConfig({ ...config, minBuyIn: Number(event.target.value) })
            }
          />
        </label>
        <label>
          Maximum chips
          <input
            type="number"
            min={config.minBuyIn}
            value={config.maxBuyIn}
            disabled={locked}
            onChange={(event) =>
              setConfig({ ...config, maxBuyIn: Number(event.target.value) })
            }
          />
        </label>
      </div>
      <label>
        <input
          type="checkbox"
          checked={ratioOn}
          disabled={locked}
          onChange={(event) => setRatioOn(event.target.checked)}
        />{" "}
        Show reference money value
      </label>
      {ratioOn && (
        <div>
          <div className="ledger-settings-grid">
            <label>
              Chips
              <input
                type="number"
                min={1}
                value={chips}
                disabled={locked}
                onChange={(event) => setChips(Number(event.target.value))}
              />
            </label>
            <label>
              Value
              <input
                type="number"
                min={0.01}
                step={0.01}
                value={amount}
                disabled={locked}
                onChange={(event) => setAmount(Number(event.target.value))}
              />
            </label>
            <label>
              Currency
              <input
                value={currency}
                maxLength={12}
                disabled={locked}
                onChange={(event) => setCurrency(event.target.value)}
              />
            </label>
          </div>
          <p>
            {fmt(chips)} chips = {currency}
            {amount}
          </p>
        </div>
      )}
      <label>
        <input
          type="checkbox"
          checked={config.approvalRequired}
          onChange={(event) =>
            setConfig({ ...config, approvalRequired: event.target.checked })
          }
        />{" "}
        Require approval for rebuys and top-ups
      </label>
      <button
        type="button"
        onClick={() =>
          emit("host:ledger:configure", {
            ...config,
            value: ratioOn ? { chips, amount, currency } : null,
          })
        }
      >
        Save Track buy-ins
      </button>
      {room.ledger?.requests
        .filter((request) => request.status === "pending")
        .map((request) => (
          <div className="ledger-request" key={request.id}>
            <span>
              {request.name} · {request.kind} {fmt(request.amount)} chips
            </span>
            <button
              type="button"
              onClick={() => emit("host:ledger:approve", { id: request.id })}
            >
              Approve
            </button>
            <button
              type="button"
              onClick={() => emit("host:ledger:decline", { id: request.id })}
            >
              Decline
            </button>
          </div>
        ))}
      {room.ledger?.rows
        .filter(
          (row) =>
            !row.final &&
            !room.roster.find((person) => person.id === row.id)?.connected,
        )
        .map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={() => emit("host:ledger:finish", { playerId: row.id })}
          >
            Finish {row.name} with {fmt(row.stack)} chips
          </button>
        ))}
      {room.ledger?.config.enabled && !room.ledger.closed && (
        <button type="button" onClick={() => emit("host:ledger:close", {})}>
          {room.gameNight ? "End night" : "Finish table"} · Settle up
        </button>
      )}
    </section>
  );
}
