import { useCallback, useEffect, useRef, useState } from 'react';
import { logs } from '@duncit/logs';

import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { errorCode } from '@/utils/errors';

import { isPosOff, POS_LOG } from './posErrors';

/** Why a read has nothing to show: it failed (Retry), or the feature is switched off. */
export type PosProblem = 'failed' | 'off' | null;

export interface PosLoad<T> {
  data: T | null;
  isLoading: boolean;
  problem: PosProblem;
  reload: () => Promise<void>;
  /** Put the server's fresher answer (a write's result) in place without asking again. */
  setData: (next: T) => void;
}

/**
 * One POS read: loads while `fetcher` is set (memoise it on its own keys),
 * reloads on pull-to-refresh, says why it failed and logs the failure by its
 * code only.
 */
export function usePosLoad<T>(fetcher: (() => Promise<T>) | null, where: string): PosLoad<T> {
  const [data, setData] = useState<T | null>(null);
  const [problem, setProblem] = useState<PosProblem>(null);
  // What is asked for now: a slower answer to an older question (another tab, fewer letters typed) is dropped.
  const asked = useRef(fetcher);
  useEffect(() => {
    asked.current = fetcher;
  }, [fetcher]);
  const load = useCallback(async () => {
    if (!fetcher) return;
    const answer = await fetcher();
    if (asked.current !== fetcher) return;
    setData(answer);
    setProblem(null);
  }, [fetcher]);
  const query = useReloadableQuery(load, {
    enabled: fetcher !== null,
    onError: (error: unknown) => {
      const off = isPosOff(error);
      setProblem(off ? 'off' : 'failed');
      if (!off) logs.mobileApp.warn(POS_LOG, where, { code: errorCode(error) });
    },
  });
  return { data, isLoading: query.isLoading, problem, reload: query.refetch, setData };
}
