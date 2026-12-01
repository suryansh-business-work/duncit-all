import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { RUN } from '../../graphql/operations';
import type { Run, RunStatus } from '../../lib/types';

const WORKING: ReadonlySet<RunStatus> = new Set(['QUEUED', 'RUNNING']);
const RESTING: ReadonlySet<RunStatus> = new Set(['WAITING', 'PAUSED']);

export const isActive = (status: RunStatus): boolean => WORKING.has(status) || RESTING.has(status);

/** How often a run is read again: closely while it works, now and then while it rests, not at all once it ended. */
export function pollFor(status: RunStatus | undefined): number {
  if (!status) return 0;
  if (WORKING.has(status)) return 1200;
  return RESTING.has(status) ? 5000 : 0;
}

/** A run and its steps, kept fresh while it is going. */
export function useRun(runId: string) {
  const { data, loading, error, startPolling, stopPolling } = useQuery<{ workflowRun: Run }>(RUN, { variables: { id: runId }, fetchPolicy: 'cache-and-network' });
  const run = data?.workflowRun;
  const every = pollFor(run?.status);
  useEffect(() => {
    if (!every) return undefined;
    startPolling(every);
    return () => stopPolling();
  }, [every, startPolling, stopPolling]);
  return { run, loading: loading && !run, error: run ? undefined : error };
}
