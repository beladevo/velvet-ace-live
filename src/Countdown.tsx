import { useEffect, useState, type ReactNode } from "react";

export function Countdown({
  deadline,
  children,
}: {
  deadline: number | null;
  children: (seconds: number) => ReactNode;
}) {
  const [seconds, setSeconds] = useState(() =>
    deadline ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : 0,
  );
  useEffect(() => {
    const update = () =>
      setSeconds(
        deadline ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : 0,
      );
    update();
    if (!deadline) return;
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [deadline]);
  return children(seconds);
}

export function useExpiringNow(
  items: readonly { createdAt: number }[],
  duration: number,
) {
  const [tick, setTick] = useState(0);
  const now = Date.now();
  useEffect(() => {
    const next = Math.min(
      ...items
        .map((item) => item.createdAt + duration)
        .filter((expiresAt) => expiresAt > now),
    );
    if (Number.isFinite(next)) {
      const timer = setTimeout(
        () => setTick((value) => value + 1),
        next - now + 20,
      );
      return () => clearTimeout(timer);
    }
  }, [items, duration, tick]);
  return now;
}
