import { useEffect, useState } from 'react';
import { crmElapsedSeconds } from '@duncit/utils';

/**
 * Seconds since the contact picked up, ticking while the call is live and
 * stopped at `endedAt` once it is over (the portal's call clock). Both times
 * are kept with the call, so it is right after the screen reopens too.
 */
export function useCallClock(
  answeredAt: string | null,
  running: boolean,
  endedAt: number | null = null,
): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!running || !answeredAt) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [answeredAt, running]);

  return crmElapsedSeconds(answeredAt, endedAt ?? now);
}
