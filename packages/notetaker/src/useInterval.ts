import { useEffect, useRef } from 'react';

/** Calls `tick` every `ms` while `ms` is set; null stops it. The latest `tick` is always the one called. */
export function useInterval(tick: () => void, ms: number | null): void {
  const latest = useRef(tick);
  useEffect(() => {
    latest.current = tick;
  });
  useEffect(() => {
    if (ms === null) return undefined;
    const timer = setInterval(() => latest.current(), ms);
    return () => clearInterval(timer);
  }, [ms]);
}
