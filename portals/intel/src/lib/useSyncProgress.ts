import { useCallback, useEffect, useRef } from 'react';
import { useQuery } from '@apollo/client/react';
import type { IntelSyncProgress } from '@duncit/gql-types';
import { INTEL_SYNC_PROGRESS, type SyncProgressData } from '../graphql/admin';

/**
 * The syncs waiting or running now, for the progress bars: asked for every two
 * seconds while one runs, and now and then otherwise, so a scheduled sync shows
 * up by itself.
 */

const RUNNING_MS = 2000;
const IDLE_MS = 15_000;
const NONE: IntelSyncProgress[] = [];

export interface SyncProgress {
  runs: IntelSyncProgress[];
  /** The sync of one connector; a running one before one waiting behind it. */
  of: (connectorId: string) => IntelSyncProgress | null;
  refetch: () => Promise<unknown>;
}

/** `onSettled` runs when a sync ends, so what it changed can be read again. */
export function useSyncProgress(onSettled?: () => void): SyncProgress {
  const { data, refetch, startPolling, stopPolling } = useQuery<SyncProgressData>(INTEL_SYNC_PROGRESS, { fetchPolicy: 'network-only' });
  const runs = data?.intelSyncProgress ?? NONE;
  const running = runs.length > 0;

  useEffect(() => {
    startPolling(running ? RUNNING_MS : IDLE_MS);
    return stopPolling;
  }, [running, startPolling, stopPolling]);

  const settled = useRef(onSettled);
  settled.current = onSettled;
  const seen = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => {
    const now = new Set(runs.map((r) => r.run_id));
    const ended = [...seen.current].some((id) => !now.has(id));
    seen.current = now;
    if (ended) settled.current?.();
  }, [runs]);

  const of = useCallback(
    (connectorId: string) => {
      const mine = runs.filter((r) => r.connector_id === connectorId);
      return mine.find((r) => r.status === 'RUNNING') ?? mine[0] ?? null;
    },
    [runs]
  );
  return { runs, of, refetch };
}

/** How far a group of syncs is together, for a source with several connectors. */
export const averagePercent = (runs: readonly IntelSyncProgress[]): number => (runs.length === 0 ? 0 : Math.floor(runs.reduce((sum, r) => sum + r.percent, 0) / runs.length));
