import { useEffect, useRef, useState } from "react";
import type { ActionType, RoomView, SocialKind } from "../shared/types";
import {
  Avatar,
  AvatarPicker,
  Board,
  Brand,
  Card,
  ChipFlight,
  ChipStack,
  money,
  type ChipFlightView,
} from "./ui";
import { DealFlights, useDealFlights } from "./dealing";
import { Countdown, useExpiringNow } from "./Countdown";
export function Player({
  room,
  deadline,
  connected,
  onAction,
  onAvatarChange,
  onSocial,
  onShow,
  onMuck,
  sound,
  toggleSound,
  onLeave,
}: {
  room: RoomView;
  deadline: number | null;
  connected: boolean;
  onAction: (type: ActionType, total?: number) => void;
  onAvatarChange: (avatar: number) => void;
  onSocial: (kind: SocialKind, content: string) => void;
  onShow: () => void;
  onMuck: () => void;
  sound: boolean;
  toggleSound: () => void;
  onLeave?: () => void;
}) {
  const game = room.game;
  const me = game?.players.find((item) => item.id === room.playerId);
  const displayStack = (id: string) =>
    room.ledger
      ? (room.ledger.rows.find((row) => row.id === id)?.stack ?? 0)
      : room.startingStack;
  const legal = game?.legal;
  const [raise, setRaise] = useState(0);
  const [peeking, setPeeking] = useState(false);
  const [alwaysShow, setAlwaysShow] = useState(
    localStorage.getItem("va-show-cards") !== "off",
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [socialOpen, setSocialOpen] = useState(false);
  const [raiseOpen, setRaiseOpen] = useState(false);
  const [message, setMessage] = useState("");
  const now = useExpiringNow(room.social, 18000);
  const [chipFx, setChipFx] = useState<ChipFlightView[]>([]);
  const screenRef = useRef<HTMLElement>(null);
  const lastChipState = useRef<{
    hand: number;
    pot: number;
    stacks: Record<string, number>;
  } | null>(null);
  const chipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dealFx = useDealFlights(screenRef, game, "phone", room.playerId);
  useEffect(() => {
    if (legal) setRaise(legal.minTotal);
    setRaiseOpen(false);
  }, [game?.hand, game?.phase, game?.turn, legal?.minTotal]);
  useEffect(() => {
    const previous = lastChipState.current;
    if (
      game &&
      previous &&
      (game.hand === previous.hand
        ? game.pot > previous.pot
        : game.hand > previous.hand && game.pot > 0)
    ) {
      const screen = screenRef.current;
      const pot = screen?.querySelector(".phone-pot");
      if (screen && pot) {
        const screenRect = screen.getBoundingClientRect();
        const potRect = pot.getBoundingClientRect();
        const x = potRect.left + potRect.width / 2 - screenRect.left;
        const y = potRect.top + potRect.height / 2 - screenRect.top;
        const flights = game.players.flatMap((player) => {
          const paid =
            (previous.stacks[player.id] ?? player.stack) - player.stack;
          const source = screen.querySelector(
            player.id === room.playerId
              ? ".my-meta .chip-stack"
              : `.opponent[data-seat="${player.seat}"] .chip-stack`,
          );
          if (paid <= 0 || !source) return [];
          const sourceRect = source.getBoundingClientRect();
          return [
            {
              key: `${game.hand}-${player.seat}-${game.pot}`,
              amount: paid,
              x,
              y,
              sx: sourceRect.left + sourceRect.width / 2 - screenRect.left - x,
              sy: sourceRect.top + sourceRect.height / 2 - screenRect.top - y,
            },
          ];
        });
        setChipFx(flights);
        if (chipTimer.current) clearTimeout(chipTimer.current);
        chipTimer.current = setTimeout(() => setChipFx([]), 1050);
      }
    }
    lastChipState.current = game
      ? {
          hand: game.hand,
          pot: game.pot,
          stacks: Object.fromEntries(
            game.players.map((player) => [player.id, player.stack]),
          ),
        }
      : null;
  }, [game?.hand, game?.pot, game?.phase, game?.turn, room.playerId]);
  useEffect(
    () => () => {
      if (chipTimer.current) clearTimeout(chipTimer.current);
    },
    [],
  );
  const amount = legal
    ? Math.max(legal.minTotal, Math.min(legal.maxTotal, raise))
    : 0;
  const opponents = (
    game?.players.filter((item) => item.id !== room.playerId) ??
    room.roster.filter((item) => item.id !== room.playerId)
  ).sort((a, b) => {
    const mySeat =
      me?.seat ??
      room.roster.find((item) => item.id === room.playerId)?.seat ??
      0;
    return ((a.seat - mySeat + 6) % 6) - ((b.seat - mySeat + 6) % 6);
  });
  const act = (type: ActionType, total?: number) => {
    onAction(type, total);
  };
  const myAvatar =
    room.roster.find((item) => item.id === room.playerId)?.avatar ?? 0;
  const visibleCards = alwaysShow || peeking || game?.phase === "showdown";
  const myHighlightedCards =
    game?.phase === "showdown"
      ? (game.winners.find((winner) => winner.seat === me?.seat)
          ?.highlightCards ?? [])
      : [];
  const reactions = ["😂", "🔥", "👏", "😮", "🍀", "❤️"];
  const displayUrl = localStorage.getItem(`va-table-url-${room.code}`);
  return (
    <main
      className={`player-screen ${raiseOpen ? "betting-open" : ""}`}
      ref={screenRef}
    >
      <header className="player-hud">
        <Brand />
        <div>
          <span>
            TABLE <b>{room.code}</b>
          </span>
          {onLeave && (
            <button
              onClick={onLeave}
              aria-label="Leave poker table and return to game night"
            >
              ← Games
            </button>
          )}
          <button
            onClick={toggleSound}
            aria-label={sound ? "Mute sound" : "Enable sound"}
          >
            {sound ? "♫" : "♪"}
          </button>
          <button
            className="player-settings-toggle"
            onClick={() => {
              setSocialOpen(false);
              setSettingsOpen((open) => !open);
            }}
            aria-label="Player settings"
            aria-expanded={settingsOpen}
          >
            ⚙
          </button>
          <button
            className="player-chat-toggle"
            onClick={() => {
              setSettingsOpen(false);
              setSocialOpen((open) => !open);
            }}
            aria-label="Chat and reactions"
            aria-controls="player-social"
            aria-expanded={socialOpen}
          >
            💬
          </button>
        </div>
      </header>
      {room.paused && (
        <p className="table-paused" role="status">
          Table paused by admin
        </p>
      )}
      {settingsOpen && (
        <div className="player-settings">
          <div className="settings-title">
            <strong>YOUR TABLE SETTINGS</strong>
            <button
              onClick={() => setSettingsOpen(false)}
              aria-label="Close settings"
            >
              ×
            </button>
          </div>
          <span>YOUR CHARACTER</span>
          <AvatarPicker value={myAvatar} onChange={onAvatarChange} />
          <label className="show-cards-setting">
            <input
              type="checkbox"
              checked={alwaysShow}
              onChange={(event) => {
                setAlwaysShow(event.target.checked);
                localStorage.setItem(
                  "va-show-cards",
                  event.target.checked ? "on" : "off",
                );
              }}
            />{" "}
            Always show my hole cards
          </label>
          <small>
            On a shared screen, keep this off and hold the cards to peek.
          </small>
        </div>
      )}
      <div className="player-status">
        <span>{connected ? "● CONNECTED" : "○ RECONNECTING"}</span>
        <span>
          NO LIMIT HOLD’EM ·{" "}
          {room.ledger
            ? `${Math.max(1, Math.floor(room.ledger.config.minBuyIn / 100))} / ${Math.max(2, Math.floor(room.ledger.config.minBuyIn / 50))}`
            : "10 / 20"}
        </span>
      </div>
      <details className="player-invite">
        <summary>
          <span className="invite-full-label">INVITE FRIENDS</span>
          <span className="invite-short-label">INVITE</span> · {room.code}
        </summary>
        <div>
          <span>{room.roster.length} / 6 SEATED</span>
          <input
            aria-label="Invite link"
            value={room.joinUrl}
            readOnly
            onFocus={(event) => event.currentTarget.select()}
          />
          {navigator.clipboard && (
            <button
              onClick={() => void navigator.clipboard.writeText(room.joinUrl)}
            >
              COPY INVITE LINK
            </button>
          )}
          {displayUrl && (
            <a href={displayUrl} target="_blank" rel="noreferrer">
              OPEN TV DISPLAY
            </a>
          )}
        </div>
      </details>
      <div className="phone-dealer" aria-label="Velvet Ace dealer">
        <picture>
          <source srcSet="/assets/dealer.avif" type="image/avif" />
          <img
            src="/assets/dealer.webp"
            alt=""
            width="600"
            height="657"
            loading="lazy"
          />
        </picture>
      </div>
      <div className="phone-table">
        <div className="phone-rail">
          <div className="phone-led">
            <div className="phone-felt">
              <div className="phone-pot" key={game?.pot ?? 0}>
                <span>TOTAL POT</span>
                <strong>◉ {money(game?.pot ?? 0)}</strong>
              </div>
              <Board game={game} compact />
              {room.insight && game && game.board.length >= 3 && (
                <span className="phone-hand-ribbon">{room.insight.hand}</span>
              )}
              <span className="phone-street">
                {game?.phase.toUpperCase() ?? "WAITING TO DEAL"}
              </span>
            </div>
          </div>
        </div>
        <div className={`opponents opponents-${opponents.length}`}>
          {opponents.map((player) => (
            <div
              className={`opponent ${game?.turn === player.seat ? "active" : ""}`}
              key={player.id}
              data-seat={player.seat}
            >
              <span className="opponent-seat-label">
                SEAT {player.seat + 1}
                {game?.dealer === player.seat ? " · D" : ""}
              </span>
              <Avatar
                avatar={
                  room.roster.find((item) => item.id === player.id)?.avatar ??
                  player.seat
                }
                name={player.name}
              />
              <ChipStack
                stack={
                  "stack" in player ? player.stack : displayStack(player.id)
                }
                startingStack={room.startingStack}
              />
              <strong>
                {player.name}
                {room.roster.some((item) => item.id === player.id && item.bot)
                  ? " · BOT"
                  : ""}
              </strong>
              <span>
                ◉{" "}
                {money(
                  "stack" in player ? player.stack : displayStack(player.id),
                )}
              </span>
              {game &&
              !["waiting", "gameover"].includes(game.phase) &&
              !("folded" in player && player.folded) ? (
                <div
                  className="opponent-cards"
                  aria-label={`${player.name}'s cards`}
                >
                  {Array.from({ length: 2 }, (_, index) => {
                    const card =
                      game.phase === "showdown" && "cards" in player
                        ? player.cards?.[index]
                        : undefined;
                    return (
                      <Card
                        key={index}
                        card={card}
                        back={!card}
                        small
                        winning={Boolean(
                          card &&
                          game.winners.some(
                            (winner) =>
                              winner.seat === player.seat &&
                              winner.highlightCards?.some(
                                (best) =>
                                  best.rank === card.rank &&
                                  best.suit === card.suit,
                              ),
                          ),
                        )}
                      />
                    );
                  })}
                </div>
              ) : null}
              {game?.phase === "showdown" &&
                game.winners.some((winner) => winner.seat === player.seat) && (
                  <span className="opponent-winner">WINNER</span>
                )}
            </div>
          ))}
        </div>
      </div>
      <DealFlights flights={dealFx} />
      {chipFx.map((flight) => (
        <ChipFlight key={flight.key} flight={flight} />
      ))}
      {game?.phase === "showdown" && game.winners.length > 0 && (
        <div className="phone-win" key={`result-${game.hand}`}>
          <strong>
            {game.winners.some((item) => item.seat === me?.seat)
              ? game.winners.length > 1
                ? "POT SPLIT!"
                : "YOU WIN!"
              : `${game.players[game.winners[0].seat]?.name} WINS`}
          </strong>
          <span>
            {game.winners
              .map((item) => `${item.name} · +${money(item.amount)}`)
              .join(" / ")}
          </span>
        </div>
      )}
      <section className="my-hand-panel">
        <div className="my-meta">
          <Avatar avatar={myAvatar} name={me?.name ?? "You"} />
          <ChipStack
            stack={me?.stack ?? displayStack(room.playerId ?? "")}
            startingStack={room.startingStack}
          />
          <div>
            <span>YOUR SEAT</span>
            <strong>
              {me?.name ??
                room.roster.find((item) => item.id === room.playerId)?.name}
            </strong>
          </div>
          <div>
            <span>YOUR STACK</span>
            <strong>
              ◉ {money(me?.stack ?? displayStack(room.playerId ?? ""))}
            </strong>
          </div>
        </div>
        <button
          className={`hole-cards ${visibleCards ? "revealed" : "concealed"}`}
          type="button"
          aria-label={
            visibleCards ? "Your hole cards" : "Hold to reveal your hole cards"
          }
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            setPeeking(true);
          }}
          onPointerUp={() => setPeeking(false)}
          onPointerCancel={() => setPeeking(false)}
          onPointerLeave={() => setPeeking(false)}
          onKeyDown={(event) => {
            if (event.key === " " || event.key === "Enter") {
              event.preventDefault();
              setPeeking(true);
            }
          }}
          onKeyUp={() => setPeeking(false)}
          onBlur={() => setPeeking(false)}
          onContextMenu={(event) => event.preventDefault()}
        >
          {me?.cards?.length ? (
            me.cards.map((card, index) => (
              <Card
                card={visibleCards ? card : undefined}
                back={!visibleCards}
                winning={
                  visibleCards &&
                  myHighlightedCards.some(
                    (made) =>
                      made.rank === card.rank && made.suit === card.suit,
                  )
                }
                key={`${game?.hand ?? 0}-${index}`}
              />
            ))
          ) : (
            <>
              <Card />
              <Card />
            </>
          )}
        </button>
        <span className="peek-hint">
          {me?.cards?.length
            ? visibleCards
              ? alwaysShow
                ? "HOLE CARDS VISIBLE"
                : "RELEASE TO HIDE"
              : "PRESS AND HOLD TO PEEK"
            : "WAITING FOR THE DEAL"}
        </span>
        {room.insight && (
          <details
            className="flop-insight"
            key={`${game?.hand}-${game?.phase}`}
          >
            <summary>
              <strong>VIEW PRIVATE HAND INSIGHT</strong>
              <span aria-hidden="true">⌄</span>
            </summary>
            <div className="insight-result">
              <strong>{room.insight.hand}</strong>
              <span>
                <strong>
                  {room.insight.winOrTiePercent === 0
                    ? "<5%"
                    : room.insight.winOrTiePercent === 100
                      ? ">95%"
                      : `~${room.insight.winOrTiePercent}%`}
                </strong>
                <small>WIN OR TIE</small>
              </span>
            </div>
            <p>{room.insight.explanation}</p>
            <small className="insight-assumption">
              Estimate against {room.insight.opponents} unknown{" "}
              {room.insight.opponents === 1 ? "hand" : "hands"} if everyone
              stays to showdown. It does not predict betting or folds.
            </small>
          </details>
        )}
      </section>
      <section className="action-panel">
        {legal ? (
          <>
            <div className="action-title">
              <span>YOUR MOVE</span>
              <Countdown deadline={deadline}>
                {(seconds) => (
                  <b className={seconds <= 10 ? "urgent" : ""}>{seconds}s</b>
                )}
              </Countdown>
            </div>
            <div className="primary-actions">
              <button
                className="fold-button"
                onClick={() => act("fold")}
                aria-label="Fold"
              >
                <span className="action-name">FOLD</span>
                <span className="action-icon" aria-hidden="true">
                  ×
                </span>
              </button>
              <button
                className="call-button"
                onClick={() => act(legal.canCheck ? "check" : "call")}
                aria-label={
                  legal.canCheck ? "Check" : `Call ${money(legal.toCall)}`
                }
              >
                <span className="action-name">
                  {legal.canCheck ? "CHECK" : `CALL ${money(legal.toCall)}`}
                </span>
                <span className="action-icon" aria-hidden="true">
                  ✓
                </span>
              </button>
              {legal.canRaise && (
                <button
                  className="bet-open-button"
                  onClick={() => setRaiseOpen(true)}
                  aria-expanded={raiseOpen}
                  aria-controls="bet-picker"
                  aria-label={
                    game?.currentBet === 0 ? "Choose bet" : "Choose raise"
                  }
                >
                  <span className="action-name">
                    {game?.currentBet === 0 ? "BET" : "RAISE"}
                  </span>
                  <span className="action-icon" aria-hidden="true">
                    ⌃
                  </span>
                </button>
              )}
            </div>
            {legal.canRaise && (
              <div className="raise-controls" id="bet-picker">
                <button
                  className="bet-picker-close"
                  onClick={() => setRaiseOpen(false)}
                  aria-label="Close bet picker"
                >
                  ×
                </button>
                <div className="raise-heading">
                  <span>{game?.currentBet === 0 ? "BET" : "RAISE TO"}</span>
                  <strong>◉ {money(amount)}</strong>
                </div>
                <div className="bet-stepper">
                  <button
                    onClick={() =>
                      setRaise(Math.max(legal.minTotal, amount - 10))
                    }
                    aria-label="Decrease bet"
                  >
                    −
                  </button>
                  <input
                    type="range"
                    min={legal.minTotal}
                    max={legal.maxTotal}
                    value={amount}
                    onChange={(event) => setRaise(Number(event.target.value))}
                    aria-label="Bet or raise amount"
                  />
                  <button
                    onClick={() =>
                      setRaise(Math.min(legal.maxTotal, amount + 10))
                    }
                    aria-label="Increase bet"
                  >
                    +
                  </button>
                </div>
                <div className="bet-presets">
                  <button onClick={() => setRaise(legal.minTotal)}>MIN</button>
                  <button
                    onClick={() =>
                      setRaise(
                        Math.min(
                          legal.maxTotal,
                          Math.max(
                            legal.minTotal,
                            game!.currentBet + Math.ceil(game!.pot / 2),
                          ),
                        ),
                      )
                    }
                  >
                    ½ POT
                  </button>
                  <button
                    onClick={() =>
                      setRaise(
                        Math.min(
                          legal.maxTotal,
                          Math.max(
                            legal.minTotal,
                            game!.currentBet + game!.pot,
                          ),
                        ),
                      )
                    }
                  >
                    FULL POT
                  </button>
                  <button onClick={() => setRaise(legal.maxTotal)}>
                    ALL IN
                  </button>
                </div>
                <button
                  className="gold-button raise-button"
                  onClick={() => {
                    act("raise", amount);
                    setRaiseOpen(false);
                  }}
                >
                  {amount === legal.maxTotal
                    ? "ALL IN"
                    : game?.currentBet === 0
                      ? "BET"
                      : "RAISE"}{" "}
                  {money(amount)} <span>♠</span>
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="waiting-action">
            <span>♠</span>
            <strong>
              {game?.phase === "showdown"
                ? (game.history.find((item) => item.kind === "win")?.message ??
                  "Hand complete")
                : me?.folded
                  ? "You folded this hand"
                  : game && game.turn >= 0
                    ? `${game.players[game.turn]?.name} is thinking…`
                    : "Waiting for the next hand"}
            </strong>
            <small>
              {game?.phase === "showdown" ? (
                room.autoDealAt ? (
                  <Countdown deadline={room.autoDealAt}>
                    {(seconds) =>
                      `Next hand starts automatically in ${seconds}s.`
                    }
                  </Countdown>
                ) : (
                  "Waiting for another player to continue."
                )
              ) : (
                "Your cards are private on this device."
              )}
            </small>
            {game?.canShow && (
              <div className="show-muck-actions">
                <button className="show-cards-button" onClick={onShow}>
                  SHOW MY HAND
                </button>
                <button className="muck-button" onClick={onMuck}>
                  MUCK
                </button>
              </div>
            )}
          </div>
        )}
      </section>
      <div
        className={`social-strip ${socialOpen ? "open" : ""}`}
        id="player-social"
        onKeyDown={(event) => {
          if (event.key === "Escape") setSocialOpen(false);
        }}
      >
        <div className="social-reactions">
          {reactions.map((emoji) => (
            <button
              key={emoji}
              onClick={() => onSocial("reaction", emoji)}
              aria-label={`React ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (message.trim()) {
              onSocial("chat", message.trim());
              setMessage("");
            }
          }}
        >
          <input
            maxLength={72}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Say something at the table…"
            aria-label="Table message"
          />
          <button type="submit" disabled={!message.trim()}>
            SEND
          </button>
        </form>
        {room.social
          .filter(
            (item) => item.kind === "chat" && now - item.createdAt < 18000,
          )
          .slice(-2)
          .map((item) => (
            <div className="social-line" key={item.id}>
              <strong>{item.name}</strong> {item.content}
            </div>
          ))}
      </div>
    </main>
  );
}
