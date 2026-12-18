import { useEffect, useRef } from 'react';
import { useQuery } from '@apollo/client/react';
import { STRATEGIC_RESEARCH_JOB } from '../queries';
import type { Job } from '../types';

const POLL_MS = 4000;

/**
 * One research, read again every few seconds while it runs. `onMoved` fires
 * when it ends or adds connections, so the map and the table follow it without
 * polling themselves.
 */
export function useResearchJob(id: string | null | undefined, onMoved: () => void) {
  const { data, error, refetch, startPolling, stopPolling } = useQuery<{ strategicResearchJob: Job }>(STRATEGIC_RESEARCH_JOB, {
    variables: { id: id ?? '' },
    skip: !id,
    fetchPolicy: 'cache-and-network',
  });
  const job = id ? data?.strategicResearchJob : undefined;
  const running = job?.status === 'RUNNING';

  useEffect(() => {
    if (!running) return undefined;
    startPolling(POLL_MS);
    return () => stopPolling();
  }, [running, startPolling, stopPolling]);

  const seen = useRef('');
  const step = job ? `${job.id}|${job.status}|${job.stats.connections}` : '';
  useEffect(() => {
    const before = seen.current;
    seen.current = step;
    // The first reading of a research is what the screen already shows.
    if (job && before.startsWith(`${job.id}|`) && before !== step) onMoved();
  }, [job, step, onMoved]);

  return { job, error, refetch };
}
