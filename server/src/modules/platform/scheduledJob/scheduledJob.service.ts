import { ScheduledJobRunModel, type IScheduledJobRun, type ScheduledJobRunEntry } from './scheduledJob.model';

export interface ScheduledJobView {
  component: string;
  operation: string;
  interval_ms: number;
  runs: number;
  failures: number;
  consecutive_failures: number;
  last_started_at: string;
  last_finished_at: string;
  last_duration_ms: number;
  last_ok: boolean;
  last_ok_at: string | null;
  last_failed_at: string | null;
  last_error: string | null;
  overdue: boolean;
  recent: Array<{ started_at: string; duration_ms: number; ok: boolean; error: string | null }>;
}

type JobRow = Pick<
  IScheduledJobRun,
  | 'component'
  | 'operation'
  | 'interval_ms'
  | 'runs'
  | 'failures'
  | 'consecutive_failures'
  | 'last_started_at'
  | 'last_finished_at'
  | 'last_duration_ms'
  | 'last_ok'
  | 'last_ok_at'
  | 'last_failed_at'
  | 'last_error'
  | 'recent'
>;

const iso = (date: Date | null | undefined): string | null => (date ? date.toISOString() : null);

/** No run has finished in twice its interval: stopped, stuck, or slower than its interval. */
export function isOverdue(row: Pick<JobRow, 'interval_ms' | 'last_finished_at'>, now: Date): boolean {
  return now.getTime() - row.last_finished_at.getTime() > 2 * row.interval_ms;
}

export function toScheduledJobView(row: JobRow, now: Date): ScheduledJobView {
  return {
    component: row.component,
    operation: row.operation,
    interval_ms: row.interval_ms,
    runs: row.runs,
    failures: row.failures,
    consecutive_failures: row.consecutive_failures,
    last_started_at: row.last_started_at.toISOString(),
    last_finished_at: row.last_finished_at.toISOString(),
    last_duration_ms: row.last_duration_ms,
    last_ok: row.last_ok,
    last_ok_at: iso(row.last_ok_at),
    last_failed_at: iso(row.last_failed_at),
    last_error: row.last_error ?? null,
    overdue: isOverdue(row, now),
    recent: row.recent.map((run: ScheduledJobRunEntry) => ({
      started_at: run.started_at.toISOString(),
      duration_ms: run.duration_ms,
      ok: run.ok,
      error: run.error,
    })),
  };
}

/**
 * Every scheduled job that has run in the last 30 days, by component and
 * operation. `failingOnly`: only the ones whose last run failed or that are overdue.
 */
export async function listScheduledJobs(failingOnly: boolean, now: Date = new Date()): Promise<ScheduledJobView[]> {
  const rows = await ScheduledJobRunModel.find({}).sort({ component: 1, operation: 1 }).lean<JobRow[]>();
  const views = rows.map((row) => toScheduledJobView(row, now));
  return failingOnly ? views.filter((view) => !view.last_ok || view.overdue) : views;
}
