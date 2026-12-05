import { memo } from "react";
import type {
  Card as PlayingCard,
  GameView,
  PlayerView,
  RosterView,
  Suit,
} from "../shared/types";

export interface ChipFlightView {
  key: string;
  amount: number;
  x: number;
  y: number;
  sx: number;
  sy: number;
}

export function ChipStack({
  stack,
  startingStack,
}: {
  stack: number;
  startingStack: number;
}) {
  const count =
    stack <= 0
      ? 0
      : Math.max(
          1,
          Math.min(7, Math.round(3 + 2 * Math.log2(stack / startingStack))),
        );
  return (
    <span className="chip-stack" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <i key={index} style={{ bottom: index * 4 }} />
      ))}
    </span>
  );
}

export function ChipFlight({ flight }: { flight: ChipFlightView }) {
  return (
    <div
      className="chip-flight"
      style={
        {
          left: flight.x,
          top: flight.y,
          "--sx": `${flight.sx}px`,
          "--sy": `${flight.sy}px`,
        } as React.CSSProperties
      }
      aria-hidden="true"
    >
      <span className="flight-chips">
        <i />
        <i />
        <i />
      </span>
      <span>+{money(flight.amount)}</span>
    </div>
  );
}

export const money = (amount = 0) =>
  new Intl.NumberFormat("en-US").format(amount);

export function Brand() {
  return (
    <span className="brand">
      <span className="brand-symbol">♠</span>
      <span>
        VELVET <b>ACE</b>
      </span>
    </span>
  );
}

function SuitMark({ suit }: { suit: Suit }) {
  const shape = {
    "♥": "M50 91 C43 84 7 58 7 31 C7 10 31 8 50 31 C69 8 93 10 93 31 C93 58 57 84 50 91Z",
    "♦": "M50 5 91 50 50 95 9 50Z",
    "♣": "M50 7 C34 7 28 20 32 31 C18 24 5 34 8 49 C11 65 28 69 40 58 C39 70 33 83 25 91 H75 C67 83 61 70 60 58 C72 69 89 65 92 49 C95 34 82 24 68 31 C72 20 66 7 50 7Z",
    "♠": "M50 5 C39 23 7 39 7 59 C7 77 31 83 43 68 C42 78 35 88 27 94 H73 C65 88 58 78 57 68 C69 83 93 77 93 59 C93 39 61 23 50 5Z",
  }[suit];
  return (
    <svg className="suit-mark" viewBox="0 0 100 100" aria-hidden="true">
      <path d={shape} fill="currentColor" />
    </svg>
  );
}

function CourtPortrait({ rank }: { rank: "J" | "Q" | "K" }) {
  return (
    <svg className="court-art" viewBox="0 0 100 132" aria-hidden="true">
      <path d="M3 4h94v124H3z" fill="#f5ecdb" />
      <path d="M3 4h94L3 128z" fill="#e7e0cd" />
      <path d="M3 4h94v124H3z" fill="none" stroke="#b59b67" strokeWidth="2" />
      <path
        d="M5 24 25 4h15L5 40zm90 68-30 36H50l45-52z"
        fill="#c7aa70"
        opacity=".65"
      />
      <path d="M5 112 35 82m60-62L65 50" stroke="#b59b67" strokeWidth="2" />
      <path
        d="M15 131c3-30 12-40 35-40s32 10 35 40"
        fill="#243f62"
        stroke="#152b47"
        strokeWidth="3"
      />
      <path
        d="M23 125 36 93l14 22 14-22 13 32"
        fill={rank === "Q" ? "#a62e48" : "#283a60"}
        stroke="#d1aa62"
        strokeWidth="2"
      />
      <path
        d="m38 94 12 20 12-20-12-6z"
        fill="#f8f2df"
        stroke="#b39053"
        strokeWidth="2"
      />
      <path d="M48 88h5v24h-5z" fill="#cba350" />
      {rank === "Q" ? (
        <>
          <path
            d="M27 54c-3-25 8-39 23-39s26 14 23 39l8 44-18-9-13 8-13-8-18 9z"
            fill="#372d33"
            stroke="#b38a52"
            strokeWidth="2"
          />
          <path
            d="M31 68c2-22 11-34 19-34s17 12 19 34l-9 26H40z"
            fill="#513c40"
          />
          <ellipse
            cx="50"
            cy="62"
            rx="19"
            ry="27"
            fill="#e2b18d"
            stroke="#704b43"
            strokeWidth="2"
          />
          <path
            d="M29 54c1-22 10-33 21-33s20 11 21 33c-9-2-15-9-20-16-5 9-11 14-22 16z"
            fill="#342a35"
          />
          <path
            d="m31 32 6-19 13 10 13-10 6 19-19 6z"
            fill="#d2a94b"
            stroke="#6e522e"
            strokeWidth="2"
          />
          <circle cx="50" cy="28" r="4" fill="#b83d5c" />
        </>
      ) : rank === "K" ? (
        <>
          <path
            d="M29 48c0-22 8-32 21-32s21 10 21 32l-5 24H34z"
            fill="#302c33"
          />
          <ellipse
            cx="50"
            cy="58"
            rx="19"
            ry="25"
            fill="#ddb18c"
            stroke="#765441"
            strokeWidth="2"
          />
          <path
            d="M31 72c4 1 8-1 11-5l8 5 8-5c3 4 7 6 11 5-2 17-10 27-19 27s-17-10-19-27z"
            fill="#4a3030"
            stroke="#261f28"
            strokeWidth="2"
          />
          <path
            d="m28 30 4-19 12 9 6-13 6 13 12-9 4 19-22 8z"
            fill="#d6aa4b"
            stroke="#674e2c"
            strokeWidth="2"
          />
          <path d="M35 29h30" stroke="#f7e6a6" strokeWidth="3" />
          <circle cx="50" cy="26" r="4" fill="#a8324b" />
        </>
      ) : (
        <>
          <path
            d="M29 54c-2-21 6-32 21-32s23 11 21 32l-7 26H36z"
            fill="#3a2d30"
          />
          <ellipse
            cx="50"
            cy="62"
            rx="19"
            ry="27"
            fill="#deb38d"
            stroke="#765441"
            strokeWidth="2"
          />
          <path
            d="M28 51c8-16 25-20 43-8l-5-15-15-9-18 9z"
            fill="#243f62"
            stroke="#ba9555"
            strokeWidth="2"
          />
          <path
            d="M51 22C59 9 70 7 77 4c-8 8-10 15-20 24"
            fill="#a62e48"
            stroke="#d5af63"
            strokeWidth="2"
          />
          <path
            d="M43 81q7 5 14 0"
            fill="none"
            stroke="#8a5550"
            strokeWidth="2"
          />
        </>
      )}
      <path
        d="M38 59h8m8 0h8"
        stroke="#392d31"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path d="M50 63v9l-3 2h6" fill="none" stroke="#98684f" strokeWidth="2" />
      <path d="M27 117h46M19 127h62" stroke="#d5ad5e" strokeWidth="3" />
    </svg>
  );
}

export const Card = memo(function Card({
  card,
  back = false,
  small = false,
  winning = false,
}: {
  card?: PlayingCard;
  back?: boolean;
  small?: boolean;
  winning?: boolean;
}) {
  const red = card?.suit === "♥" || card?.suit === "♦";
  const court = card && ["J", "Q", "K"].includes(card.rank);
  return (
    <div
      className={`playing-card ${small ? "small" : ""} ${red ? "red" : ""} ${court ? "court" : ""} ${back ? "back" : ""} ${!card && !back ? "empty" : ""} ${winning ? "winning-card" : ""}`}
      aria-label={
        card
          ? `${card.rank} of ${card.suit}`
          : back
            ? "Face-down card"
            : "Empty card position"
      }
    >
      {card && (
        <>
          <span className="card-corner">
            {card.rank}
            <SuitMark suit={card.suit} />
          </span>
          {court ? (
            <CourtPortrait rank={card.rank as "J" | "Q" | "K"} />
          ) : (
            <span className="card-pip">
              <SuitMark suit={card.suit} />
            </span>
          )}
          <span className="card-corner bottom">
            {card.rank}
            <SuitMark suit={card.suit} />
          </span>
        </>
      )}
      {back && <span className="back-mark">♠</span>}
    </div>
  );
});

export function Avatar({
  avatar,
  name,
  active = false,
}: {
  avatar: number;
  name: string;
  active?: boolean;
}) {
  return (
    <div
      className={`avatar ${active ? "active" : ""}`}
      style={
        {
          "--avatar-x": `${(avatar % 3) * 50}%`,
          "--avatar-y": `${Math.floor(avatar / 3) * 100}%`,
        } as React.CSSProperties
      }
      aria-label={name}
      role="img"
    />
  );
}

export function AvatarPicker({
  value,
  onChange,
}: {
  value: number;
  onChange: (avatar: number) => void;
}) {
  return (
    <div
      className="avatar-picker"
      role="group"
      aria-label="Choose your character"
    >
      {Array.from({ length: 6 }, (_, avatar) => (
        <button
          key={avatar}
          type="button"
          className={value === avatar ? "selected" : ""}
          onClick={() => onChange(avatar)}
          aria-label={`Character ${avatar + 1}`}
          aria-pressed={value === avatar}
        >
          <Avatar avatar={avatar} name={`Character ${avatar + 1}`} />
        </button>
      ))}
    </div>
  );
}

type SeatPlayer = PlayerView | RosterView;
export const Seat = memo(function Seat({
  player,
  seat,
  game,
  avatar,
  bot = false,
  bubble,
  startingStack = 1500,
  displayStack,
}: {
  player?: SeatPlayer;
  seat: number;
  game: GameView | null;
  avatar?: number;
  bot?: boolean;
  bubble?: string;
  startingStack?: number;
  displayStack?: number;
}) {
  const inGame = player && "stack" in player ? player : undefined;
  const shownStack = inGame?.stack ?? displayStack ?? startingStack;
  const isTurn = game?.turn === seat;
  const winner = game?.winners.some((item) => item.seat === seat);
  return (
    <div
      className={`seat seat-${seat} ${isTurn ? "turn" : ""} ${winner ? "winner" : ""} ${inGame?.folded ? "folded" : ""}`}
    >
      {player ? (
        <>
          <Avatar
            avatar={avatar ?? seat}
            name={player.name}
            active={isTurn || winner}
          />
          {bubble && (
            <div
              className={`seat-bubble ${bubble.length <= 4 ? "emoji" : ""}`}
              key={bubble}
            >
              {bubble}
            </div>
          )}
          {game?.dealer === seat && (
            <span className="dealer-chip" aria-label="Dealer button">
              D
            </span>
          )}
          <div className="seat-info">
            <strong>
              {player.name}
              {bot ? " · BOT" : ""}
            </strong>
            <span>◉ {money(shownStack)}</span>
          </div>
          <ChipStack stack={shownStack} startingStack={startingStack} />
          {inGame?.bet ? (
            <span className="seat-bet">
              <i />
              {money(inGame.bet)}
            </span>
          ) : null}
          {inGame?.mucked || inGame?.lastAction ? (
            <span className="seat-action">
              {inGame.mucked ? "MUCKED" : inGame.lastAction}
            </span>
          ) : null}
          {inGame &&
          game &&
          !["waiting", "gameover"].includes(game.phase) &&
          !inGame.folded ? (
            <div
              className={`seat-cards ${game.phase === "showdown" ? "showdown" : ""}`}
            >
              {Array.from({ length: 2 }, (_, index) => {
                const card =
                  game.phase === "showdown" ? inGame.cards?.[index] : undefined;
                return (
                  <Card
                    key={index}
                    card={card}
                    back={!card}
                    small
                    winning={Boolean(
                      card &&
                      winner &&
                      game.winners.some(
                        (item) =>
                          item.seat === seat &&
                          item.highlightCards?.some(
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
          {winner && game?.phase === "showdown" && (
            <span className="seat-winner-label">WINNER</span>
          )}
        </>
      ) : (
        <>
          <div className="empty-avatar">+</div>
          <span className="empty-label">OPEN SEAT</span>
        </>
      )}
    </div>
  );
});

export const Board = memo(function Board({
  game,
  compact = false,
}: {
  game: GameView | null;
  compact?: boolean;
}) {
  const highlighted =
    game?.phase === "showdown"
      ? game.winners.flatMap((winner) => winner.highlightCards ?? [])
      : [];
  return (
    <div className={`board ${compact ? "compact" : ""}`}>
      {Array.from({ length: 5 }, (_, index) => (
        <Card
          key={index}
          card={game?.board[index]}
          small={compact}
          winning={Boolean(
            highlighted.some(
              (card) =>
                card.rank === game?.board[index]?.rank &&
                card.suit === game?.board[index]?.suit,
            ),
          )}
        />
      ))}
    </div>
  );
});
