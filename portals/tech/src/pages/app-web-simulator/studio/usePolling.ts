import { useEffect } from 'react';

export const POLL_MS = 3000;

interface Pollable {
  startPolling: (ms: number) => void;
  stopPolling: () => void;
}

/** Asks again every few seconds while there is something to wait for, and stops when there is not. */
export function usePolling({ startPolling, stopPolling }: Pollable, active: boolean): void {
  useEffect(() => {
    if (!active) return undefined;
    startPolling(POLL_MS);
    return stopPolling;
  }, [active, startPolling, stopPolling]);
}
