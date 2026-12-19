import { useCallback, useState } from 'react';
import { logs } from '@duncit/logs';

import { errorCode, toErrorMessage } from '@/utils/errors';

/** One Venue Smart change at a time: whether it runs, and the plain sentence when it failed. */
export interface VenueSmartAction {
  busy: boolean;
  error: string | null;
  /** Runs `action`; answers its result, or null when it failed (the sentence is in `error`). */
  run: <T>(action: () => Promise<T>) => Promise<T | null>;
  clear: () => void;
}

/**
 * Runs a change against the server and keeps its outcome for the screen: the
 * server's own sentence when it sends one (a refused counter, a bad address),
 * else `fallback`. Failures are logged by their code only — never the input,
 * which can hold a device name or a camera address.
 */
export function useVenueSmartAction(logTag: string, fallback: string): VenueSmartAction {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async <T>(action: () => Promise<T>): Promise<T | null> => {
      setBusy(true);
      setError(null);
      try {
        return await action();
      } catch (error_) {
        setError(toErrorMessage(error_, fallback));
        logs.mobileApp.warn('venue-smart', logTag, { code: errorCode(error_) });
        return null;
      } finally {
        setBusy(false);
      }
    },
    [fallback, logTag],
  );

  const clear = useCallback(() => setError(null), []);
  return { busy, error, run, clear };
}
