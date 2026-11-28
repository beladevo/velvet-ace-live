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

export function Card({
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
          <span className="card-pip">
            <SuitMark suit={card.suit} />
          </span>
          <span className="card-corner bottom">
            {card.rank}
            <SuitMark suit={card.suit} />
          </span>
        </>
      )}
      {back && <span className="back-mark">♠</span>}
    </div>
  );
}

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
export function Seat({
  player,
  seat,
  game,
  avatar,
  bot = false,
  bubble,
  startingStack = 1500,
}: {
  player?: SeatPlayer;
  seat: number;
  game: GameView | null;
  avatar?: number;
  bot?: boolean;
  bubble?: string;
  startingStack?: number;
}) {
  const inGame = player && "stack" in player ? player : undefined;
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
            <span>◉ {money(inGame?.stack ?? startingStack)}</span>
          </div>
          <ChipStack
            stack={inGame?.stack ?? startingStack}
            startingStack={startingStack}
          />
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
          {inGame?.cards?.length && game?.phase === "showdown" ? (
            <div className="seat-cards">
              {inGame.cards.map((card, index) => (
                <Card
                  key={index}
                  card={card}
                  small
                  winning={Boolean(
                    winner &&
                    game.winners.some(
                      (item) =>
                        item.seat === seat &&
                        item.highlightCards?.some(
                          (best) =>
                            best.rank === card.rank && best.suit === card.suit,
                        ),
                    ),
                  )}
                />
              ))}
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
}

export function Board({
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
}
