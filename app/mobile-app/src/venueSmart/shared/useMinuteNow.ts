import { useEffect, useState } from 'react';

const MINUTE_MS = 60_000;

/** The time now, moved on every minute while the screen is open, for "12 min" words that keep up. */
export function useMinuteNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}
