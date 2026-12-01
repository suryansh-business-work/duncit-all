import { useCallback, useEffect, useRef } from 'react';
import { notify, notifyError, notifySuccess } from '@duncit/dialogs';
import { backgroundJobNotice, settledJobs } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import type { BackgroundJob, BackgroundJobStatus } from './queries';

type Translate = ReturnType<typeof useTranslation>['t'];

/** Say how a job ended. A cancel was the person's own doing, so it passes quietly. */
function announce(job: BackgroundJob, t: Translate): void {
  const notice = backgroundJobNotice(job);
  if (!notice) return;
  const say = { error: notifyError, success: notifySuccess, warning: (message: string) => notify(message, 'warning') };
  say[notice.tone](t(notice.key, { count: notice.count, vars: notice.vars }));
}

/**
 * Notices the moment a job stops running.
 *
 * Only a job SEEN running counts, so reopening a console full of finished jobs
 * announces nothing. `track` marks a job the caller has just started, which
 * covers the one that finishes before the list is next read.
 *
 * `subscribe` lets a grid ask to be told when a job on its table ends — the
 * rows it deleted are still on screen until the grid refetches.
 */
export function useJobSettlement(jobs: readonly BackgroundJob[]) {
  const { t } = useTranslation();
  const lastStatus = useRef(new Map<string, BackgroundJobStatus>());
  const listeners = useRef(new Map<string, Set<() => void>>());

  useEffect(() => {
    for (const job of settledJobs(jobs, lastStatus.current)) {
      listeners.current.get(job.table)?.forEach((listener) => listener());
      announce(job, t);
    }
  }, [jobs, t]);

  const track = useCallback((id: string) => {
    lastStatus.current.set(id, 'RUNNING');
  }, []);

  const subscribe = useCallback((table: string, listener: () => void) => {
    const set = listeners.current.get(table) ?? new Set<() => void>();
    set.add(listener);
    listeners.current.set(table, set);
    return () => {
      set.delete(listener);
    };
  }, []);

  return { track, subscribe };
}
