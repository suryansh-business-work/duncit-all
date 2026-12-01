import { useCallback, useEffect, useRef, useState } from 'react';
import { WA_OPS_POLL_MS } from '@duncit/utils';

import type { WaAiTagInput } from '@/generated/graphql/graphql';
import {
  CrmAppWaAiJobDocument,
  CrmAppWaCancelAiTaggingDocument,
  CrmAppWaStartAiTaggingDocument,
} from '@/graphql/waOps';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { usePoll } from '@/hooks/usePoll';
import { gqlRequest } from '@/services/graphql.client';
import type { WaAiJob } from './types';
import { useWaAction } from './useWaAction';

const NO_VARS = {};

/**
 * The background AI tagging job: start it, follow it while it runs, stop it.
 * `onFinished` runs once for a job this screen saw running, so the list it
 * changed can be read again.
 */
export function useAiTagging(onFinished: () => void) {
  const { run, busy, error, clearError } = useWaAction('WaAiTagging');
  const { data, refetch } = useGqlQuery(CrmAppWaAiJobDocument, NO_VARS);
  const [finished, setFinished] = useState<WaAiJob | null>(null);
  const watched = useRef<string | null>(null);
  const job = data?.waAiJob ?? null;
  const running = job?.status === 'RUNNING';
  usePoll(refetch, WA_OPS_POLL_MS, running, 'crm-app/WaAiTagging');

  useEffect(() => {
    if (!job) return;
    if (job.status === 'RUNNING') {
      watched.current = job.id;
      return;
    }
    if (watched.current !== job.id) return;
    watched.current = null;
    setFinished(job);
    onFinished();
  }, [job, onFinished]);

  const start = useCallback(
    (input: WaAiTagInput) =>
      run('start', async () => {
        setFinished(null);
        const { waStartAiTagging } = await gqlRequest(CrmAppWaStartAiTaggingDocument, { input });
        watched.current = waStartAiTagging.id;
        await refetch();
      }),
    [run, refetch],
  );
  const cancel = useCallback(
    () =>
      run('cancel', async () => {
        await gqlRequest(CrmAppWaCancelAiTaggingDocument, {});
        await refetch();
      }),
    [run, refetch],
  );
  const clear = useCallback(() => {
    setFinished(null);
    clearError();
  }, [clearError]);

  return {
    job: running ? job : null,
    finished,
    running,
    busy: busy !== null,
    error,
    start,
    cancel,
    clear,
  };
}

export type AiTagging = ReturnType<typeof useAiTagging>;
