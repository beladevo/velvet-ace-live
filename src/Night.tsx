import { useState } from "react";
import type { BoardSessionView, RoomView } from "../shared/types";
import { Board, Brand } from "./ui";
import { Player } from "./Player";
import {
  BuyInChoice,
  LedgerHostControls,
  LedgerPanel,
  LedgerPhone,
} from "./Ledger";

const title = (kind: BoardSessionView["kind"]) =>
  kind === "checkers" ? "דמקה · Checkers" : "שש־בש · Backgammon";
const playerName = (room: RoomView, id: string | null) =>
  room.roster.find((person) => person.id === id)?.name ?? "Open seat";

function CheckersBoard({
  session,
  onMove,
}: {
  session: BoardSessionView;
  onMove?: (from: number, to: number) => void;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const squares = session.checkers?.squares ?? [];
  return (
    <div className="checkers-board" role="group" aria-label="Checkers board">
      {squares.map((piece, index) => (
        <button
          key={index}
          type="button"
          className={`checkers-square ${(Math.floor(index / 8) + (index % 8)) % 2 ? "dark" : "light"} ${selected === index ? "selected" : ""}`}
          disabled={!onMove}
          aria-label={`Row ${Math.floor(index / 8) + 1}, column ${(index % 8) + 1}${piece ? `, ${piece > 0 ? "gold" : "burgundy"} ${Math.abs(piece) === 2 ? "king" : "piece"}` : ""}`}
          onClick={() => {
            if (selected !== null && selected !== index) {
              onMove?.(selected, index);
              setSelected(null);
            } else setSelected(index);
          }}
        >
          {piece !== 0 && (
            <span className={`checker ${piece > 0 ? "gold" : "burgundy"}`}>
              {Math.abs(piece) === 2 ? "★" : ""}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

function BackgammonBoard({
  session,
  onMove,
  onRoll,
}: {
  session: BoardSessionView;
  onMove?: (from: number, to: number, die: number) => void;
  onRoll?: () => void;
}) {
  const [from, setFrom] = useState<number | null>(null);
  const [to, setTo] = useState<number | null>(null);
  const [die, setDie] = useState<number | null>(null);
  const state = session.backgammon;
  if (!state) return null;
  return (
    <div className="backgammon-layout">
      <div
        className="backgammon-board"
        role="group"
        aria-label="Backgammon points"
      >
        {state.points.map((count, index) => (
          <button
            key={index}
            type="button"
            disabled={!onMove}
            className={`bg-point ${index % 2 ? "odd" : "even"} ${from === index || to === index ? "selected" : ""}`}
            aria-label={`Point ${index + 1}, ${Math.abs(count)} ${count > 0 ? "gold" : count < 0 ? "burgundy" : ""} checkers`}
            onClick={() => {
              if (from === null) setFrom(index);
              else setTo(index);
            }}
          >
            <span>{index + 1}</span>
            <b>
              {count ? `${count > 0 ? "●" : "○"} × ${Math.abs(count)}` : ""}
            </b>
          </button>
        ))}
      </div>
      <div className="bg-controls">
        <span>
          Bar: ● {state.bar[0]} · ○ {state.bar[1]}
        </span>
        <span>
          Off: ● {state.off[0]} · ○ {state.off[1]}
        </span>
        <span>Dice: {state.dice.length ? state.dice.join(" · ") : "—"}</span>
        {onRoll && (
          <button type="button" onClick={onRoll} disabled={state.rolled}>
            Roll dice
          </button>
        )}
        {onMove && (
          <>
            <button type="button" onClick={() => setFrom(-1)}>
              From bar
            </button>
            <button type="button" onClick={() => setTo(24)}>
              Bear off
            </button>
            <label>
              Use die{" "}
              <select
                value={die ?? ""}
                onChange={(event) => setDie(Number(event.target.value))}
              >
                <option value="">Choose</option>
                {[...new Set(state.dice)].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={from === null || to === null || die === null}
              onClick={() => {
                if (from !== null && to !== null && die !== null)
                  onMove(from, to, die);
                setFrom(null);
                setTo(null);
                setDie(null);
              }}
            >
              Move checker
            </button>
          </>
        )}
        {onMove && (
          <small>
            Choose a starting point, destination, and die. The server checks
            every move.
          </small>
        )}
      </div>
    </div>
  );
}

function BoardPanel({
  room,
  session,
  viewerId,
  action,
}: {
  room: RoomView;
  session: BoardSessionView;
  viewerId?: string | null;
  action?: (action: string, from?: number, to?: number, die?: number) => void;
}) {
  const side = session.players.indexOf(viewerId ?? "");
  const myTurn = side >= 0 && side === session.turn && session.winner === null;
  return (
    <section className="night-board-panel">
      <div className="night-board-heading">
        <h2>{title(session.kind)}</h2>
        <span>
          {session.winner === null
            ? session.players[1]
              ? `${playerName(room, session.players[session.turn])} to move`
              : "Waiting for opponent"
            : `${playerName(room, session.players[session.winner])} wins`}
        </span>
      </div>
      <div className="night-players">
        <span>● {playerName(room, session.players[0])}</span>
        <span>○ {playerName(room, session.players[1])}</span>
      </div>
      {session.kind === "checkers" ? (
        <CheckersBoard
          session={session}
          onMove={myTurn ? (from, to) => action?.("move", from, to) : undefined}
        />
      ) : (
        <BackgammonBoard
          session={session}
          onRoll={myTurn ? () => action?.("roll") : undefined}
          onMove={
            myTurn
              ? (from, to, die) => action?.("move", from, to, die)
              : undefined
          }
        />
      )}
      {myTurn &&
        session.checkers?.forcedFrom !== null &&
        session.checkers?.forcedFrom !== undefined && (
          <p>Continue the capture with the same piece.</p>
        )}
    </section>
  );
}

function HostControls({
  room,
  emit,
}: {
  room: RoomView;
  emit: (event: string, payload: object) => void;
}) {
  if (!room.isHost) return null;
  const options = [
    { id: "poker", name: "♠ Poker" },
    ...(room.boards ?? []).map((board) => ({
      id: board.id,
      name: title(board.kind),
    })),
  ];
  const display = room.display ?? ["poker"];
  const tableUrl = localStorage.getItem(`va-table-url-${room.code}`);
  return (
    <details className="night-host-controls">
      <summary>Host controls</summary>
      <div>
        <LedgerHostControls room={room} emit={emit} />
        <strong>Show on TV</strong>
        {options.map((option) => (
          <label key={option.id}>
            <input
              type="checkbox"
              checked={display.includes(option.id)}
              onChange={() => {
                const next = display.includes(option.id)
                  ? display.filter((id) => id !== option.id)
                  : [...display, option.id].slice(-2);
                if (next.length) emit("night:display", { ids: next });
              }}
            />{" "}
            {option.name}
          </label>
        ))}
        {tableUrl && (
          <a href={tableUrl} target="_blank" rel="noreferrer">
            Open TV display
          </a>
        )}
        <button
          type="button"
          onClick={() => {
            if (confirm("Finish this game night for everyone?"))
              emit("host:end-night", {});
          }}
        >
          End night
        </button>
      </div>
    </details>
  );
}

export function NightPlayer({
  room,
  deadline,
  connected,
  sound,
  toggleSound,
  emit,
}: {
  room: RoomView;
  deadline: number | null;
  connected: boolean;
  sound: boolean;
  toggleSound: () => void;
  emit: (event: string, payload: object) => void;
}) {
  const id = room.playerId;
  const inPoker = !!id && !!room.pokerPlayers?.includes(id);
  const ledgerSeat = room.ledger?.rows.find((row) => row.id === id);
  const ownBoard = room.boards?.find((board) => board.players.includes(id));
  if (room.nightEnded)
    return (
      <main className="night-screen">
        <Brand />
        <h1>Game night finished</h1>
        {room.ledger && <LedgerPanel ledger={room.ledger} closed />}
      </main>
    );
  if (inPoker)
    return (
      <>
        <Player
          room={room}
          deadline={deadline}
          connected={connected}
          sound={sound}
          toggleSound={toggleSound}
          onAction={(type, total) => emit("player:action", { type, total })}
          onAvatarChange={(avatar) => emit("player:avatar", { avatar })}
          onSocial={(kind, content) => emit("player:social", { kind, content })}
          onShow={() => emit("player:show", {})}
          onMuck={() => emit("player:muck", {})}
          onLeave={() => emit("night:poker:leave", {})}
        />
        <HostControls room={room} emit={emit} />
        <LedgerPhone room={room} emit={emit} />
      </>
    );
  return (
    <main className="night-screen">
      <header className="night-header">
        <Brand />
        <span>GAME NIGHT · {room.code}</span>
        <span>{connected ? "LIVE" : "RECONNECTING"}</span>
      </header>
      <HostControls room={room} emit={emit} />
      {ownBoard ? (
        <>
          <button
            type="button"
            className="night-link"
            onClick={() => emit("night:board:leave", { id: ownBoard.id })}
          >
            ← Leave game
          </button>
          <BoardPanel
            room={room}
            session={ownBoard}
            viewerId={id}
            action={(action, from, to, die) =>
              emit("night:board:action", {
                id: ownBoard.id,
                action,
                from,
                to,
                die,
              })
            }
          />
        </>
      ) : (
        <div className="night-lobby">
          <div>
            <span className="eyebrow">ONE ROOM, MANY GAMES</span>
            <h1>Pick your game.</h1>
            <p>
              Invite friends with code <strong>{room.code}</strong>. Everyone
              uses the same link.
            </p>
          </div>
          <section className="night-games">
            <article>
              <h2>♠ Poker</h2>
              <p>{room.pokerPlayers?.length ?? 0} / 6 seated</p>
              {room.ledger ? (
                ledgerSeat ? (
                  ledgerSeat.final ? (
                    <p>
                      Finished with {ledgerSeat.stack.toLocaleString()} chips
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => emit("night:poker:join", {})}
                    >
                      Return to poker with {ledgerSeat.stack.toLocaleString()}{" "}
                      chips
                    </button>
                  )
                ) : (
                  <BuyInChoice room={room} emit={emit} />
                )
              ) : (
                <button
                  type="button"
                  onClick={() => emit("night:poker:join", {})}
                >
                  Take a seat
                </button>
              )}
            </article>
            <article>
              <h2>◉ דמקה</h2>
              <p>Two-player checkers</p>
              <button
                type="button"
                onClick={() => emit("night:board:create", { kind: "checkers" })}
              >
                Start game
              </button>
            </article>
            <article>
              <h2>⚄ שש־בש</h2>
              <p>Two-player backgammon</p>
              <button
                type="button"
                onClick={() =>
                  emit("night:board:create", { kind: "backgammon" })
                }
              >
                Start game
              </button>
            </article>
          </section>
          <LedgerPhone room={room} emit={emit} />
          <h2>Open games</h2>
          <div className="night-open-games">
            {room.boards
              ?.filter((board) => !board.players[1] && board.winner === null)
              .map((board) => (
                <article key={board.id}>
                  <strong>{title(board.kind)}</strong>
                  <span>Hosted by {playerName(room, board.players[0])}</span>
                  <button
                    type="button"
                    onClick={() => emit("night:board:join", { id: board.id })}
                  >
                    Join
                  </button>
                </article>
              ))}
          </div>
          <h2>Friends here</h2>
          <p>
            {room.roster
              .filter((person) => person.connected)
              .map((person) => person.name)
              .join(" · ")}
          </p>
        </div>
      )}
    </main>
  );
}

export function NightTV({
  room,
  connected,
}: {
  room: RoomView | null;
  connected: boolean;
}) {
  if (!room)
    return (
      <main className="loading-screen">
        <Brand />
        <span>{connected ? "Opening game night…" : "Reconnecting…"}</span>
      </main>
    );
  if (room.nightEnded)
    return (
      <main className="night-tv">
        <Brand />
        <h1>Game night finished</h1>
        {room.ledger && <LedgerPanel ledger={room.ledger} closed />}
      </main>
    );
  const display = room.display ?? ["poker"];
  return (
    <main className="night-tv">
      <header className="night-header">
        <Brand />
        <span>PRIVATE GAME NIGHT</span>
        <strong>{room.code}</strong>
      </header>
      <div className={`night-tv-views ${display.length === 2 ? "split" : ""}`}>
        {display.map((id) =>
          id === "poker" ? (
            <section key={id} className="night-tv-game">
              <h2>♠ Texas Hold’em</h2>
              <p>{room.pokerPlayers?.length ?? 0} / 6 players</p>
              <div className="night-poker-table">
                <Board game={room.game} />
                <strong>Pot {room.game?.pot ?? 0}</strong>
                <span>{room.game?.phase ?? "Waiting for players"}</span>
              </div>
              <div className="night-poker-players">
                {room.game?.players.map((player) => (
                  <span key={player.id}>
                    {player.name} · {player.stack}
                  </span>
                ))}
              </div>
            </section>
          ) : room.boards?.find((board) => board.id === id) ? (
            <BoardPanel
              key={id}
              room={room}
              session={room.boards.find((board) => board.id === id)!}
            />
          ) : null,
        )}
      </div>
      {room.ledger && <LedgerPanel ledger={room.ledger} />}
      <aside className="night-tv-join">
        <img
          src={`/api/rooms/${room.code}/qr.svg`}
          alt={`Scan to join game night ${room.code}`}
        />
        <span>Scan to join · {room.code}</span>
      </aside>
    </main>
  );
}
