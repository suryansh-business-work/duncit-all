import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import type { MutationWaStartAiTaggingArgs, WaAiTagInput } from '@duncit/gql-types';
import { WA_OPS_POLL_MS } from '@duncit/utils';
import { useWaAction } from '../useWaAction';
import { WA_AI_JOB, WA_CANCEL_AI_TAGGING, WA_START_AI_TAGGING, type WaAiJobView } from '../waOps.gql';

/**
 * The background AI tagging job: start it, follow it while it runs, stop it. `onFinished` fires once
 * for a job this page saw running, so the table it changed can be read again.
 */
export function useAiTagging(onFinished?: () => void) {
  const { run, saving, error, clearError } = useWaAction('WaAiTagging');
  const { data, startPolling, stopPolling, refetch } = useQuery<{ waAiJob: WaAiJobView | null }>(WA_AI_JOB, { fetchPolicy: 'network-only' });
  const [startMut] = useMutation<{ waStartAiTagging: WaAiJobView }, MutationWaStartAiTaggingArgs>(WA_START_AI_TAGGING);
  const [cancelMut] = useMutation<{ waCancelAiTagging: WaAiJobView | null }>(WA_CANCEL_AI_TAGGING);
  const [finished, setFinished] = useState<WaAiJobView | null>(null);
  const watched = useRef<string | null>(null);
  const job = data?.waAiJob ?? null;
  const running = job?.status === 'RUNNING';

  useEffect(() => {
    if (running) startPolling(WA_OPS_POLL_MS);
    else stopPolling();
  }, [running, startPolling, stopPolling]);

  useEffect(() => {
    if (!job) return;
    if (job.status === 'RUNNING') {
      watched.current = job.id;
      return;
    }
    if (watched.current !== job.id) return;
    watched.current = null;
    setFinished(job);
    onFinished?.();
  }, [job, onFinished]);

  const start = useCallback(
    (input: WaAiTagInput) =>
      run('start', async () => {
        setFinished(null);
        const { data: started } = await startMut({ variables: { input } });
        watched.current = started?.waStartAiTagging.id ?? null;
        await refetch();
      }),
    [run, startMut, refetch],
  );
  const cancel = useCallback(
    () =>
      run('cancel', async () => {
        await cancelMut();
        await refetch();
      }),
    [run, cancelMut, refetch],
  );
  const clear = useCallback(() => {
    setFinished(null);
    clearError();
  }, [clearError]);

  return { job: running ? job : null, finished, running, saving, error, start, cancel, clear };
}
