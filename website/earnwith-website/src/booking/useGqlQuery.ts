import { useCallback, useEffect, useState } from 'react';
import { errorText, gqlRequest } from './api';

export interface QueryState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

/**
 * A read the island needs, fetched when `enabled` and again when its variables
 * change. A newer request always wins: an answer that arrives after the
 * visitor moved on is dropped, never shown for the wrong choice.
 */
export function useGqlQuery<T>(url: string, query: string, variables: Record<string, unknown>, enabled: boolean, fallback: string): QueryState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify(variables);

  useEffect(() => {
    if (!enabled) {
      setData(null);
      setLoading(false);
      return;
    }
    let live = true;
    setLoading(true);
    setError(null);
    gqlRequest<T>(url, query, JSON.parse(key) as Record<string, unknown>, fallback)
      .then((result) => {
        if (live) setData(result);
      })
      .catch((failure: unknown) => {
        if (live) setError(errorText(failure, fallback));
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [url, query, key, enabled, fallback, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { data, loading, error, reload };
}
