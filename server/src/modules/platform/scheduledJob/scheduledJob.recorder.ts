import { logs } from '@observability/log';
import { maskSensitiveText } from '@modules/ai/askDuncit/audit/askDuncit.redact';
import { ERROR_MAX_CHARS, RECENT_RUNS, ScheduledJobRunModel } from './scheduledJob.model';

export interface ScheduledJobIdentity {
  component: string;
  operation: string;
  intervalMs: number;
}

/** A failed run's message as Tech may read it: emails, phones, cards and secrets masked, cut short. */
export function runErrorText(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return maskSensitiveText(message, ERROR_MAX_CHARS);
}

/**
 * Write how one run went onto its job's row (one upsert). Never throws: a run
 * log that cannot be written is logged as a warning and the job carries on.
 * `error` is undefined for a run that succeeded.
 */
export async function recordScheduledJobRun(
  job: ScheduledJobIdentity,
  startedAt: Date,
  error: unknown,
  finishedAt: Date = new Date()
): Promise<void> {
  const ok = error === undefined;
  const text = ok ? null : runErrorText(error);
  const duration = Math.max(0, finishedAt.getTime() - startedAt.getTime());
  const outcome = ok
    ? { $set: { consecutive_failures: 0, last_ok_at: finishedAt }, $inc: { runs: 1 } }
    : { $set: { last_failed_at: finishedAt, last_error: text }, $inc: { runs: 1, failures: 1, consecutive_failures: 1 } };
  try {
    await ScheduledJobRunModel.updateOne(
      { component: job.component, operation: job.operation },
      {
        $set: {
          ...outcome.$set,
          interval_ms: job.intervalMs,
          last_started_at: startedAt,
          last_finished_at: finishedAt,
          last_duration_ms: duration,
          last_ok: ok,
        },
        $inc: outcome.$inc,
        $push: { recent: { $each: [{ started_at: startedAt, duration_ms: duration, ok, error: text }], $slice: -RECENT_RUNS } },
      },
      { upsert: true }
    );
  } catch (recordError) {
    logs.server.warn('scheduled-jobs', 'record', {
      error: recordError,
      msg: `could not record a run of ${job.component}/${job.operation}`,
    });
  }
}
