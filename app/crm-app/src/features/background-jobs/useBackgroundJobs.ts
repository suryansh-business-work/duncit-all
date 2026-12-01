import { useEffect } from 'react';
import { AppState } from 'react-native';
import { isJobRunning, type BackgroundJobKind } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { usePoll } from '@/hooks/usePoll';
import { onTableSettled, useJobsStore } from './jobsStore';

const SCOPE = 'crm-app/backgroundJobs';
/** How often a running job's progress is read: the portal's header polls too, the phone a little less often. */
export const JOBS_POLL_MS = 3000;

/** The person's jobs and what they can do with them. */
export function useBackgroundJobs() {
  const jobs = useJobsStore((s) => s.jobs);
  const { load, cancel, dismiss, clearFinished } = useJobsStore.getState();
  return {
    jobs,
    running: jobs.filter(isJobRunning).length,
    refresh: load,
    cancel,
    dismiss,
    clearFinished,
  };
}

/** How many jobs of one kind are running (the email verifier's "N checks running"). */
export const useRunningJobs = (kind: BackgroundJobKind): number =>
  useJobsStore((s) => s.jobs.filter((job) => job.kind === kind && isJobRunning(job)).length);

/** Run `reload` when a job on this list's table ends. */
export function useTableSettled(table: string | null, reload: () => void): void {
  useEffect(() => (table ? onTableSettled(table, reload) : undefined), [table, reload]);
}

/** Keeps the jobs read while signed in: at sign-in, back in front, and while one runs. */
export function useBackgroundJobsSync(signedIn: boolean): void {
  const running = useJobsStore((s) => s.jobs.some(isJobRunning));

  useEffect(() => {
    if (!signedIn) return undefined;
    const store = useJobsStore.getState();
    fireAndForget(store.load(), logs.crmApp, SCOPE, 'load');
    fireAndForget(store.loadTables(), logs.crmApp, SCOPE, 'loadTables');
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') fireAndForget(store.load(), logs.crmApp, SCOPE, 'load');
    });
    return () => {
      subscription.remove();
      store.reset();
    };
  }, [signedIn]);

  usePoll(useJobsStore.getState().load, JOBS_POLL_MS, signedIn && running, SCOPE);
}
