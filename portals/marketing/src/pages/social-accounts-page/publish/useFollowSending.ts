import { useEffect } from 'react';

/** A post going out right now is followed until it lands — every few seconds, and only while one is. */
const FOLLOW_MS = 5_000;

interface Followed {
  startPolling: (interval: number) => void;
  stopPolling: () => void;
}

/** Reads a query again and again while something in it is going out. */
export function useFollowSending(sending: boolean, { startPolling, stopPolling }: Followed): void {
  useEffect(() => {
    if (!sending) return undefined;
    startPolling(FOLLOW_MS);
    return () => stopPolling();
  }, [sending, startPolling, stopPolling]);
}
