import { useEffect, useState } from 'react';
import { venuePairingSecondsLeft } from '@duncit/utils';

const secondsLeft = (until: string): number => venuePairingSecondsLeft(until, Date.now());

/** Whole seconds until `until` (an ISO instant), ticking each second down to 0. */
export function useCountdown(until: string): number {
  const [left, setLeft] = useState(() => secondsLeft(until));
  useEffect(() => {
    setLeft(secondsLeft(until));
    const timer = setInterval(() => setLeft(secondsLeft(until)), 1000);
    return () => clearInterval(timer);
  }, [until]);
  return left;
}
