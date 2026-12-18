import { useEffect, useRef } from 'react';

import { CrmAppStrategicResearchJobDocument } from '@/graphql/strategic';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { usePoll } from '@/hooks/usePoll';

const POLL_MS = 4000;

/**
 * One research, read again every few seconds while it runs. `onMoved` fires
 * when it ends or adds connections, so the map and the list follow it without
 * polling themselves.
 */
export function useStrategicJob(id: string | null | undefined, onMoved: () => void) {
  const { data, refetch } = useGqlQuery(
    CrmAppStrategicResearchJobDocument,
    { id: id ?? '' },
    { skip: !id },
  );
  const job = id ? (data?.strategicResearchJob ?? null) : null;
  usePoll(refetch, POLL_MS, job?.status === 'RUNNING', 'crm-app/useStrategicJob');

  const seen = useRef('');
  const step = job ? `${job.id}|${job.status}|${job.stats.connections}` : '';
  useEffect(() => {
    const before = seen.current;
    seen.current = step;
    // The first reading of a research is what the screen already shows.
    if (job && before.startsWith(`${job.id}|`) && before !== step) onMoved();
  }, [job, step, onMoved]);

  return { job, refetch };
}
