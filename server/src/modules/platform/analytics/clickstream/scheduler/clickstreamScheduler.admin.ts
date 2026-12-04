import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { z } from 'zod';
import { TIME_OF_DAY } from '@utils/regex';
import { validate } from '@utils/validate';
import { recordClickstreamAudit, type AuditActorRef } from '../audit/clickstreamAudit.recorder';
import { clickstreamEnvironment } from '../clickstream.features';
import { pageOf } from '../analytics/clickstreamFilter';
import { CLICKSTREAM_JOBS, JOB_BY_KEY } from './clickstreamJobs';
import { nextRunAfter, upcomingRuns } from './clickstreamSchedule';
import { ensureJobConfigs } from './clickstreamScheduler.service';
import { JobConfigModel, JobRunModel, RUN_STATUSES, SCHEDULE_KINDS, type IJobConfig, type IJobRun } from './clickstreamScheduler.model';

/** Scheduler & Audit: the jobs as the console lists them, their edits, and their run history. */

const notFound = () => new GraphQLError('Unknown job.', { extensions: { code: 'NOT_FOUND' } });
const time = z.string().regex(TIME_OF_DAY, 'Use HH:mm');

export const jobEditSchema = z
  .object({
    key: z.string().refine((key) => JOB_BY_KEY.has(key), 'Unknown job'),
    enabled: z.boolean().optional(),
    schedule: z
      .object({
        kind: z.enum(SCHEDULE_KINDS),
        every_minutes: z.number().int().min(5).max(59).optional(),
        minute: z.number().int().min(0).max(59).optional(),
        time_of_day: time.optional(),
        weekday: z.number().int().min(0).max(6).optional(),
        day_of_month: z.number().int().min(1).max(28).optional(),
        cron: z.string().trim().max(100).optional(),
      })
      .optional(),
    timezone: z.string().trim().min(1).max(60).optional(),
    window_start: z.union([z.literal(''), time]).optional(),
    window_end: z.union([z.literal(''), time]).optional(),
    max_duration_minutes: z.number().int().min(1).max(240).optional(),
    batch_size: z.number().int().min(100).max(50_000).optional(),
    retry_count: z.number().int().min(0).max(5).optional(),
    retry_interval_minutes: z.number().int().min(1).max(1_440).optional(),
    max_cpu_pct: z.number().int().min(10).max(100).optional(),
    reason: z.string().trim().min(3).max(500),
  })
  .strict()
  .refine((input) => (input.window_start === undefined) === (input.window_end === undefined), { path: ['window_end'], message: 'Give both ends of the window, or neither' })
  .refine((input) => input.schedule?.kind !== 'CRON' || Boolean(input.schedule.cron), { path: ['schedule', 'cron'], message: 'Write the cron expression' });

function present(config: IJobConfig, last: { status: string; started_at: Date; completed_at: Date | null; error: string } | undefined) {
  const job = JOB_BY_KEY.get(config.key);
  return {
    key: config.key,
    label: job?.label ?? config.key,
    description: job?.description ?? '',
    feature: job?.feature ?? null,
    enabled: config.enabled,
    paused: config.paused,
    schedule: config.schedule,
    timezone: config.timezone,
    window_start: config.window_start,
    window_end: config.window_end,
    max_duration_minutes: config.max_duration_minutes,
    batch_size: config.batch_size,
    retry_count: config.retry_count,
    retry_interval_minutes: config.retry_interval_minutes,
    concurrency: config.concurrency,
    max_cpu_pct: config.max_cpu_pct,
    running: Boolean(config.running_until && config.running_until > new Date()),
    next_run_at: config.next_run_at?.toISOString() ?? null,
    last_run_at: config.last_run_at?.toISOString() ?? null,
    last_status: last?.status ?? null,
    last_error: last?.error ?? '',
    upcoming: safeUpcoming(config),
  };
}

function safeUpcoming(config: IJobConfig): string[] {
  try {
    return upcomingRuns(config.schedule, config.timezone, 3).map((at) => at.toISOString());
  } catch {
    // A cron that no longer parses shows no upcoming runs; saving it was refused, so it can only come from an old row.
    return [];
  }
}

export async function listJobs() {
  await ensureJobConfigs();
  const configs = await JobConfigModel.find({ environment: clickstreamEnvironment() });
  const lasts = await JobRunModel.aggregate<{ _id: string; status: string; started_at: Date; completed_at: Date | null; error: string }>([
    { $match: { environment: clickstreamEnvironment() } },
    { $sort: { started_at: -1 } },
    { $group: { _id: '$job_key', status: { $first: '$status' }, started_at: { $first: '$started_at' }, completed_at: { $first: '$completed_at' }, error: { $first: '$error' } } },
  ]);
  const byKey = new Map(lasts.map((row) => [row._id, row]));
  const order = new Map(CLICKSTREAM_JOBS.map((job, index) => [job.key, index]));
  return configs.sort((a, b) => (order.get(a.key) ?? 99) - (order.get(b.key) ?? 99)).map((config) => present(config, byKey.get(config.key)));
}

async function configOf(key: string): Promise<IJobConfig> {
  await ensureJobConfigs();
  const config = await JobConfigModel.findOne({ environment: clickstreamEnvironment(), key });
  if (!config) throw notFound();
  return config;
}

export async function editJob(raw: unknown, actor: AuditActorRef) {
  const input = await validate(jobEditSchema, raw);
  const config = await configOf(input.key);
  const before = present(config, undefined);
  const { key: _key, reason, schedule, ...rest } = input;
  if (schedule) config.set('schedule', { ...config.schedule, ...schedule });
  config.set({ ...rest, updated_by_id: actor.id });
  // Throws in words for a cron that is not one, before anything is saved.
  config.set('next_run_at', nextRunAfter(config.schedule, config.timezone, new Date()));
  await config.save();
  await recordClickstreamAudit({ category: 'SCHEDULER', action: 'manageClickstreamScheduler', actor, reason, before, after: present(config, undefined) });
  return present(config, undefined);
}

export async function setPaused(key: string, paused: boolean, reason: string, actor: AuditActorRef) {
  const config = await configOf(key);
  config.set({ paused, updated_by_id: actor.id, ...(paused ? {} : { next_run_at: nextRunAfter(config.schedule, config.timezone, new Date()) }) });
  await config.save();
  await recordClickstreamAudit({ category: 'SCHEDULER', action: paused ? 'pauseClickstreamJob' : 'resumeClickstreamJob', actor, reason, scope: { job: key } });
  return present(config, undefined);
}

/** Asks a running run to stop; it stops between batches and is recorded as CANCELLED. */
export async function cancelRun(runId: string, actor: AuditActorRef): Promise<boolean> {
  if (!Types.ObjectId.isValid(runId)) throw new GraphQLError('Unknown run.', { extensions: { code: 'NOT_FOUND' } });
  const updated = await JobRunModel.updateOne({ _id: runId, status: 'RUNNING' }, { $set: { cancel_requested: true } });
  if (updated.matchedCount === 0) throw new GraphQLError('That run is not running.', { extensions: { code: 'CONFLICT' } });
  await recordClickstreamAudit({ category: 'SCHEDULER', action: 'cancelClickstreamJobRun', actor, scope: { run_id: runId } });
  return true;
}

export async function jobHistory(args: { key?: string | null; status?: string | null; page?: number | null; page_size?: number | null }) {
  const { size, index, skip } = pageOf(args.page, args.page_size);
  const match: Record<string, unknown> = { environment: clickstreamEnvironment() };
  if (args.key) match.job_key = args.key;
  if (args.status && (RUN_STATUSES as readonly string[]).includes(args.status)) match.status = args.status;
  const [rows, total] = await Promise.all([JobRunModel.find(match).sort({ started_at: -1 }).skip(skip).limit(size).lean(), JobRunModel.countDocuments(match)]);
  return {
    page: index,
    page_size: size,
    total,
    runs: rows.map(toRunPub),
  };
}

type RunRow = Pick<IJobRun, 'job_key' | 'status' | 'trigger' | 'dry_run' | 'attempt' | 'started_at' | 'completed_at' | 'duration_ms' | 'processed' | 'deleted' | 'failed' | 'bytes_recovered' | 'error' | 'details'> & { _id: unknown };

/** A run as the console and the MCP tool read it. */
export function toRunPub(row: RunRow) {
  return {
      id: String(row._id),
      job_key: row.job_key,
      status: row.status,
      trigger: row.trigger,
      dry_run: row.dry_run,
      attempt: row.attempt,
      started_at: row.started_at.toISOString(),
      completed_at: row.completed_at?.toISOString() ?? null,
      duration_ms: row.duration_ms,
      processed: row.processed,
      deleted: row.deleted,
      failed: row.failed,
      bytes_recovered: row.bytes_recovered,
      error: row.error,
      details_json: JSON.stringify(row.details ?? {}),
  };
}
