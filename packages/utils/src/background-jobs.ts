/**
 * The long-running work a person started on the server (a bulk delete, a
 * re-score, a bulk email check): how far it got and what each kind is called.
 * Shared by the portals' header drawer and the Duncit CRM app's Background
 * tasks screen. Copy keys are literals, so the localization gate sees each one.
 */

export type BackgroundJobStatus = 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

export type BackgroundJobKind =
  | 'BULK_DELETE'
  | 'AI_TRANSLATE'
  | 'MEDIA_ORGANIZE'
  | 'EMAIL_VERIFY'
  | 'LEAD_QUALITY_RECALC'
  | 'LEAD_DISCOVERY';

/** One row a bulk delete could not remove (or a batch a translation lost), with the reason. */
export interface BackgroundJobFailure {
  id: string;
  message: string;
}

export interface BackgroundJob {
  id: string;
  kind: BackgroundJobKind;
  /** BULK_DELETE: the table query. Empty for other kinds. */
  table: string;
  label: string;
  url: string;
  /** BULK_DELETE only. */
  mode: 'SELECTED' | 'ALL' | null;
  status: BackgroundJobStatus;
  total: number;
  succeeded: number;
  failed: number;
  failures: BackgroundJobFailure[];
  error_message: string;
  created_at: string;
  finished_at: string | null;
}

type JobCounts = Pick<BackgroundJob, 'status' | 'total' | 'succeeded' | 'failed'>;

export const isJobRunning = (job: Pick<BackgroundJob, 'status'>): boolean => job.status === 'RUNNING';

/** Rows the job has dealt with so far, deleted or refused. */
const processed = (job: JobCounts): number => Math.min(job.total, job.succeeded + job.failed);

/**
 * How far one job has got, 0–100.
 *
 * A completed job reads 100 even when its counts fall short: a row someone else
 * deleted first, or a batch a restart interrupted, is not left to do.
 */
export function jobPercent(job: JobCounts): number {
  if (job.status === 'COMPLETED') return 100;
  if (job.total <= 0) return 0;
  return Math.round((processed(job) / job.total) * 100);
}

/**
 * One number for every running job: rows done across them over rows in scope
 * across them — so a 10-row job finishing does not claim half of a 10,000-row one.
 */
export function overallPercent(jobs: readonly JobCounts[]): number {
  const running = jobs.filter(isJobRunning);
  const total = running.reduce((sum, job) => sum + job.total, 0);
  if (total <= 0) return 0;
  const done = running.reduce((sum, job) => sum + processed(job), 0);
  return Math.round((done / total) * 100);
}

/** The status chip's copy. */
export const JOB_STATUS_KEYS: Readonly<Record<BackgroundJobStatus, string>> = {
  RUNNING: 'shell.jobs.statusRunning',
  COMPLETED: 'shell.jobs.statusCompleted',
  FAILED: 'shell.jobs.statusFailed',
  CANCELLED: 'shell.jobs.statusCancelled',
};

/** What a job is called at each status — a delete counts rows, a translation keys. */
export const JOB_TITLE_KEYS: Readonly<Record<BackgroundJobKind, Readonly<Record<BackgroundJobStatus, string>>>> = {
  BULK_DELETE: {
    RUNNING: 'shell.jobs.deleting',
    COMPLETED: 'shell.jobs.deleted',
    FAILED: 'shell.jobs.stopped',
    CANCELLED: 'shell.jobs.cancelled',
  },
  AI_TRANSLATE: {
    RUNNING: 'shell.jobs.translating',
    COMPLETED: 'shell.jobs.translated',
    FAILED: 'shell.jobs.translateStopped',
    CANCELLED: 'shell.jobs.translateCancelled',
  },
  MEDIA_ORGANIZE: {
    RUNNING: 'shell.jobs.organizing',
    COMPLETED: 'shell.jobs.organized',
    FAILED: 'shell.jobs.organizeStopped',
    CANCELLED: 'shell.jobs.organizeCancelled',
  },
  EMAIL_VERIFY: {
    RUNNING: 'shell.jobs.verifying',
    COMPLETED: 'shell.jobs.verified',
    FAILED: 'shell.jobs.verifyStopped',
    CANCELLED: 'shell.jobs.verifyCancelled',
  },
  LEAD_QUALITY_RECALC: {
    RUNNING: 'shell.jobs.rescoring',
    COMPLETED: 'shell.jobs.rescored',
    FAILED: 'shell.jobs.rescoreStopped',
    CANCELLED: 'shell.jobs.rescoreCancelled',
  },
  LEAD_DISCOVERY: {
    RUNNING: 'shell.jobs.discovering',
    COMPLETED: 'shell.jobs.discovered',
    FAILED: 'shell.jobs.discoverStopped',
    CANCELLED: 'shell.jobs.discoverCancelled',
  },
};

/** The line under the bar when some of the work did not land. */
export const JOB_FAILED_KEYS: Readonly<Record<BackgroundJobKind, string>> = {
  BULK_DELETE: 'shell.jobs.failedRows',
  AI_TRANSLATE: 'shell.jobs.unusableKeys',
  MEDIA_ORGANIZE: 'shell.jobs.unmovedFiles',
  EMAIL_VERIFY: 'shell.jobs.uncheckedEmails',
  LEAD_QUALITY_RECALC: 'shell.jobs.unscoredLeads',
  LEAD_DISCOVERY: 'shell.jobs.refusedFinds',
};

const NOTICE_KEYS: Readonly<Record<BackgroundJobKind, { stopped: string; partial: string; done: string }>> = {
  BULK_DELETE: {
    stopped: 'shell.jobs.stoppedNotice',
    partial: 'shell.jobs.partialNotice',
    done: 'shell.jobs.doneNotice',
  },
  AI_TRANSLATE: {
    stopped: 'shell.jobs.translateStoppedNotice',
    partial: 'shell.jobs.translatePartialNotice',
    done: 'shell.jobs.translateDoneNotice',
  },
  MEDIA_ORGANIZE: {
    stopped: 'shell.jobs.organizeStoppedNotice',
    partial: 'shell.jobs.organizePartialNotice',
    done: 'shell.jobs.organizeDoneNotice',
  },
  EMAIL_VERIFY: {
    stopped: 'shell.jobs.verifyStoppedNotice',
    partial: 'shell.jobs.verifyPartialNotice',
    done: 'shell.jobs.verifyDoneNotice',
  },
  LEAD_QUALITY_RECALC: {
    stopped: 'shell.jobs.rescoreStoppedNotice',
    partial: 'shell.jobs.rescorePartialNotice',
    done: 'shell.jobs.rescoreDoneNotice',
  },
  LEAD_DISCOVERY: {
    stopped: 'shell.jobs.discoverStoppedNotice',
    partial: 'shell.jobs.discoverPartialNotice',
    done: 'shell.jobs.discoverDoneNotice',
  },
};

export interface BackgroundJobNotice {
  tone: 'error' | 'warning' | 'success';
  key: string;
  count?: number;
  vars: Record<string, string | number>;
}

/** How a job that stopped running says it ended; null for a cancel, which was the person's own doing. */
export function backgroundJobNotice(
  job: Pick<BackgroundJob, 'kind' | 'status' | 'label' | 'error_message' | 'succeeded' | 'failed'>,
): BackgroundJobNotice | null {
  const keys = NOTICE_KEYS[job.kind];
  const vars = { label: job.label, reason: job.error_message };
  if (job.status === 'FAILED') return { tone: 'error', key: keys.stopped, vars };
  if (job.status !== 'COMPLETED') return null;
  if (job.failed === 0) return { tone: 'success', key: keys.done, count: job.succeeded, vars };
  // `deleted`, `translated`, `moved` and `checked` are the same count, named for each kind's sentence.
  const counts = {
    deleted: job.succeeded,
    translated: job.succeeded,
    moved: job.succeeded,
    checked: job.succeeded,
    scored: job.succeeded,
    found: job.succeeded,
    failed: job.failed,
  };
  return { tone: 'warning', key: keys.partial, vars: { ...vars, ...counts } };
}

/**
 * Which jobs just stopped running, given what each was last seen doing. Only a
 * job SEEN running counts, so reopening a console full of finished jobs
 * announces nothing. Updates `lastStatus` in place.
 */
export function settledJobs<T extends Pick<BackgroundJob, 'id' | 'status'>>(
  jobs: readonly T[],
  lastStatus: Map<string, BackgroundJobStatus>,
): T[] {
  return jobs.filter((job) => {
    const before = lastStatus.get(job.id);
    lastStatus.set(job.id, job.status);
    return before === 'RUNNING' && job.status !== 'RUNNING';
  });
}
