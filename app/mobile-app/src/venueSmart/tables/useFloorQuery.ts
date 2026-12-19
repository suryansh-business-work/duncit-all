import { useCallback, useEffect, useRef, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { logs } from '@duncit/logs';

import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { isFeatureOff } from './tableModel';

export const FLOOR_LOG = 'venue-smart-tables';

/** Why a load came back empty: a failure (with Retry), or the feature switched off. */
export type FloorProblem = 'failed' | 'off' | null;

export interface FloorQuery<T> {
  data: T | null;
  isLoading: boolean;
  problem: FloorProblem;
  reload: () => Promise<void>;
}

/**
 * One floor-plan read: loads on mount and whenever `fetcher` changes, reloads
 * on pull-to-refresh, and says why it failed. A failure is logged, never
 * swallowed.
 */
export function useFloorQuery<T>(fetcher: () => Promise<T>, where: string): FloorQuery<T> {
  const [data, setData] = useState<T | null>(null);
  const [problem, setProblem] = useState<FloorProblem>(null);
  const load = useCallback(async () => {
    setData(await fetcher());
    setProblem(null);
  }, [fetcher]);
  const query = useReloadableQuery(load, {
    onError: (error) => {
      logs.mobileApp.warn(FLOOR_LOG, where, { error });
      setProblem(isFeatureOff(error) ? 'off' : 'failed');
    },
  });
  return { data, isLoading: query.isLoading, problem, reload: query.refetch };
}

/**
 * A floor-plan write: which one is running (`busy`, by key) and the plain
 * message of the last one that failed. `run` answers whether it worked.
 */
export function useFloorAction(where: string) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    async (key: string, action: () => Promise<unknown>, fallbackKey: string) => {
      setBusy(key);
      setError(null);
      try {
        await action();
        return true;
      } catch (failure: unknown) {
        logs.mobileApp.warn(FLOOR_LOG, where, { error: failure, key });
        setError(toErrorMessage(failure, t(fallbackKey)));
        return false;
      } finally {
        setBusy(null);
      }
    },
    [t, where],
  );
  return { busy, error, run };
}

/**
 * Reload when the screen comes back into view (the owner changed a table on
 * its own page and went back), never on the first view: that one has its load.
 */
export function useReloadOnReturn(reload: () => void | Promise<void>) {
  const focused = useIsFocused();
  const wasFocused = useRef(focused);
  useEffect(() => {
    if (focused && !wasFocused.current) fireAndForget(Promise.resolve(reload()));
    wasFocused.current = focused;
  }, [focused, reload]);
}
