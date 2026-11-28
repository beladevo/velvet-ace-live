import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import type { GameView } from "../shared/types";
import { Card } from "./ui";

interface DealFlight {
  key: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  delay: number;
  card?: GameView["board"][number];
}

export function useDealFlights(
  rootRef: RefObject<HTMLElement | null>,
  game: GameView | null,
  mode: "phone" | "table",
  playerId?: string | null,
) {
  const [flights, setFlights] = useState<DealFlight[]>([]);
  const previous = useRef<{ hand: number; board: number } | null>(null);
  const sawWaiting = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = game
      ? { hand: game.hand, board: game.board.length }
      : null;
    if (!game) {
      sawWaiting.current = true;
      return;
    }
    const newHand = before ? game.hand !== before.hand : sawWaiting.current;
    const newBoard = Boolean(
      before && game.hand === before.hand && game.board.length > before.board,
    );
    if (!newHand && !newBoard) return;

    const root = rootRef.current;
    const dealer = root?.querySelector(
      mode === "phone" ? ".phone-dealer" : ".dealer",
    );
    if (!root || !dealer) return;
    const rootBox = root.getBoundingClientRect();
    const dealerBox = dealer.getBoundingClientRect();
    const x = dealerBox.left + dealerBox.width / 2 - rootBox.left;
    const y = dealerBox.top + dealerBox.height * 0.72 - rootBox.top;
    const next: DealFlight[] = [];
    const add = (
      selector: string,
      key: string,
      delay: number,
      card?: DealFlight["card"],
    ) => {
      const target = root.querySelector(selector)?.getBoundingClientRect();
      if (!target) return;
      next.push({
        key,
        x,
        y,
        dx: target.left + target.width / 2 - rootBox.left - x,
        dy: target.top + target.height / 2 - rootBox.top - y,
        delay,
        card,
      });
    };

    if (newHand) {
      const active = game.players.filter((player) => !player.folded);
      for (let round = 0; round < 2; round++) {
        active.forEach((player, index) => {
          const cards =
            mode === "table"
              ? `.seat-${player.seat} .seat-cards .playing-card:nth-child(${round + 1})`
              : player.id === playerId
                ? `.hole-cards .playing-card:nth-child(${round + 1})`
                : `.opponent[data-seat="${player.seat}"] .opponent-cards .playing-card:nth-child(${round + 1})`;
          add(
            cards,
            `${game.hand}-${player.seat}-${round}`,
            (round * active.length + index) * 95,
          );
        });
      }
    } else {
      for (let index = before!.board; index < game.board.length; index++) {
        add(
          `.board .playing-card:nth-child(${index + 1})`,
          `${game.hand}-board-${index}`,
          (index - before!.board) * 140,
          game.board[index],
        );
      }
    }
    setFlights(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setFlights([]), 650 + next.length * 105);
  }, [game?.hand, game?.board.length, mode, playerId, rootRef]);

  useLayoutEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return flights;
}

export function DealFlights({ flights }: { flights: DealFlight[] }) {
  return flights.map((flight) => (
    <div
      className="deal-flight"
      key={flight.key}
      style={
        {
          left: flight.x,
          top: flight.y,
          "--deal-x": `${flight.dx}px`,
          "--deal-y": `${flight.dy}px`,
          animationDelay: `${flight.delay}ms`,
        } as CSSProperties
      }
      aria-hidden="true"
    >
      <Card card={flight.card} back={!flight.card} small />
    </div>
  ));
}
