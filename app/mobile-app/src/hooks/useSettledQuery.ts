import { useEffect, useRef, useState } from 'react';
import { logs } from '@duncit/logs';

import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { toErrorMessage } from '@/utils/errors';

/** Long enough that typing an amount does not fire a request per keystroke. */
const SETTLE_MS = 600;

export interface SettledQueryState<T> {
  result: T | null;
  /** Why the request failed, in words for the reader. */
  error: string | null;
  /** The inputs on screen have no answer yet. */
  isLoading: boolean;
}

interface Answer<T> {
  key: string;
  result: T | null;
  error: string | null;
}

/**
 * One server answer for the inputs on screen, asked once they stop changing.
 * `vars` null asks nothing. An answer only counts while it answers exactly the
 * inputs on screen: a change hides the last one at once (`isLoading` until the
 * new one lands), so nothing stale is ever read as current — and a late answer
 * for older inputs is dropped. `ask` gets the settled inputs themselves, so no
 * closure from a newer render can answer for older ones.
 */
export function useSettledQuery<V, T>(
  vars: V | null,
  ask: (settled: V) => Promise<T>,
  failedText: string,
  logTag: string,
): SettledQueryState<T> {
  const key = vars === null ? null : JSON.stringify(vars);
  const settled = useDebouncedValue(key, SETTLE_MS);
  const [answer, setAnswer] = useState<Answer<T> | null>(null);
  const askRef = useRef(ask);
  askRef.current = ask;

  useEffect(() => {
    if (settled === null) return undefined;
    let active = true;
    askRef
      .current(JSON.parse(settled) as V)
      .then((result) => {
        if (active) setAnswer({ key: settled, result, error: null });
      })
      .catch((err: unknown) => {
        logs.mobileApp.warn(logTag, 'query', { error: err });
        if (active)
          setAnswer({ key: settled, result: null, error: toErrorMessage(err, failedText) });
      });
    return () => {
      active = false;
    };
  }, [settled, failedText, logTag]);

  const current = key !== null && answer?.key === key ? answer : null;
  return {
    result: current?.result ?? null,
    error: current?.error ?? null,
    isLoading: key !== null && current === null,
  };
}
