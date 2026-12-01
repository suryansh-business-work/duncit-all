import { useEffect } from 'react';

/** How often a page that shows something still running asks again. */
export const POLL_MS = 8000;

/** Ask again while something is running, and stop when it ends or the page is left. */
export function usePolling(running: boolean, start: (ms: number) => void, stop: () => void): void {
  useEffect(() => {
    if (running) start(POLL_MS);
    else stop();
    return stop;
  }, [running, start, stop]);
}
