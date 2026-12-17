import { useEffect, useState } from 'react';
import { venuePairingSecondsLeft } from '@duncit/utils';

/** Seconds left until `until`, ticking every second and stopping at 0. */
export function useCountdown(until: string): number {
  const [left, setLeft] = useState(() => venuePairingSecondsLeft(until, Date.now()));
  useEffect(() => {
    setLeft(venuePairingSecondsLeft(until, Date.now()));
    const timer = setInterval(() => {
      const next = venuePairingSecondsLeft(until, Date.now());
      setLeft(next);
      if (next === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [until]);
  return left;
}
