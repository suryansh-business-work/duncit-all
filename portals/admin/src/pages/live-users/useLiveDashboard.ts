import { useMemo, useRef } from 'react';
import { useQuery } from '@apollo/client/react';
import { createLogger, fireAndForget } from '@duncit/logs';
import { LIVE_USERS_DASHBOARD, SHARED_LIVE_USERS_DASHBOARD, type LiveUsersDashboard } from './documents';
import { filterInput, type LiveFilterState } from './liveFilter';
import { useLiveSignal, type LiveSignalState } from './useLiveSignal';

const LOGGER = createLogger('portal');

/** While the signal is live the timer is only a safety net; without it, the timer is the clock. */
export const SAFETY_POLL_MS = 60_000;
export const POLL_MS = 30_000;

/** OFFLINE: the last read failed; the board keeps the figures it has and says how old they are. */
export type LiveStatus = LiveSignalState | 'OFFLINE';

export interface LiveReading {
  dashboard: LiveUsersDashboard | null;
  loading: boolean;
  error: Error | null;
  status: LiveStatus;
  /** When the server made the figures on screen. */
  syncedAt: string | null;
  refresh: () => void;
}

interface QueryLike {
  dashboard: LiveUsersDashboard | null | undefined;
  loading: boolean;
  error: Error | undefined;
  refetch: () => Promise<unknown>;
}

/** One reading's state for the board, whichever door it came through. */
export function toReading({ dashboard, loading, error, refetch }: QueryLike, signal: LiveSignalState): LiveReading {
  return {
    dashboard: dashboard ?? null,
    loading: loading && !dashboard,
    error: error ?? null,
    status: error ? 'OFFLINE' : signal,
    syncedAt: dashboard?.generated_at ?? null,
    refresh: () => fireAndForget(refetch(), LOGGER, 'live-users', 'refresh'),
  };
}

/** The signed-in board: re-read when the server signals a change, and on a slow timer in case a signal is missed. */
export function useLiveDashboard(filter: LiveFilterState): LiveReading {
  const variables = useMemo(() => ({ filter: filterInput(filter) }), [filter]);
  const refetch = useRef<() => Promise<unknown>>(() => Promise.resolve());
  const signal = useLiveSignal(() => fireAndForget(refetch.current(), LOGGER, 'live-users', 'signal.refetch'));
  const query = useQuery(LIVE_USERS_DASHBOARD, {
    variables,
    pollInterval: signal === 'LIVE' ? SAFETY_POLL_MS : POLL_MS,
  });
  refetch.current = query.refetch;
  const dashboard = (query.data ?? query.previousData)?.liveUsersDashboard;
  return toReading({ dashboard, loading: query.loading, error: query.error, refetch: query.refetch }, signal);
}

/** A share link's board: no session, so no socket — it re-reads on the timer. */
export function useSharedDashboard(token: string, pass: string | null, filter: LiveFilterState, skip: boolean): LiveReading {
  const variables = useMemo(() => ({ token, pass, filter: filterInput(filter) }), [token, pass, filter]);
  const query = useQuery(SHARED_LIVE_USERS_DASHBOARD, { variables, skip, pollInterval: POLL_MS });
  const dashboard = (query.data ?? query.previousData)?.sharedLiveUsersDashboard;
  return toReading({ dashboard, loading: query.loading, error: query.error, refetch: query.refetch }, 'POLLING');
}
