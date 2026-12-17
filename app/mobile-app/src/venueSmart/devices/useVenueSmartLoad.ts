import { useCallback, useState } from 'react';
import { logs } from '@duncit/logs';

import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { errorCode, toErrorMessage } from '@/utils/errors';

/** The code the server answers for a Venue Smart feature that is switched off. */
export const FEATURE_DISABLED = 'FEATURE_DISABLED';

/** One Venue Smart read: its data and the state a screen draws around it. */
export interface VenueSmartLoad<T> {
  data: T | null;
  loading: boolean;
  /** The read failed for a reason other than the feature being off. */
  failed: boolean;
  /** The server says the feature is switched off. */
  off: boolean;
  retrying: boolean;
  retry: () => void;
  /** Put a fresher copy in place (a save's answer) without asking again. */
  setData: (next: T) => void;
}

/**
 * Loads one Venue Smart read while `fetcher` is set (memoise it on its own
 * keys: a new fetcher reloads). A switched-off feature reads as `off`, any
 * other failure as `failed` and is logged without its payload; pull-to-refresh
 * reloads it too.
 */
export function useVenueSmartLoad<T>(
  fetcher: (() => Promise<T>) | null,
  logTag: string,
): VenueSmartLoad<T> {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const [off, setOff] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async () => {
    if (!fetcher) return;
    const next = await fetcher();
    setData(next);
    setFailed(false);
    setOff(false);
  }, [fetcher]);

  const query = useReloadableQuery(load, {
    enabled: fetcher !== null,
    onError: (error: unknown) => {
      const code = errorCode(error);
      if (code === FEATURE_DISABLED) {
        setOff(true);
        return;
      }
      setFailed(true);
      logs.mobileApp.warn('venue-smart', logTag, { code, message: toErrorMessage(error, '') });
    },
  });

  const { refetch } = query;
  const retry = useCallback(() => {
    setRetrying(true);
    void refetch().finally(() => setRetrying(false));
  }, [refetch]);

  return {
    data,
    loading: fetcher !== null && query.isLoading,
    failed,
    off,
    retrying,
    retry,
    setData,
  };
}
