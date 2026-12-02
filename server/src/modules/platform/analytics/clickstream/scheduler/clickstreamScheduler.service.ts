import os from 'node:os';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { getAppTimeZone } from '@utils/app-time';
import { startClusterJob } from '@utils/clusterJob';
import { recordClickstreamAudit, type AuditActorRef } from '../audit/clickstreamAudit.recorder';
import { clickstreamEnvironment } from '../clickstream.features';
import { isServerFeatureOn } from '../config/clickstreamConfig.flags';
import { getConfigState } from '../config/clickstreamConfig.store';
import { CLICKSTREAM_JOBS, JOB_BY_KEY } from './clickstreamJobs';
import type { ClickstreamJobDefinition, JobResult } from './clickstreamJobs.types';
import { inWindow, nextRunAfter } from './clickstreamSchedule';
import { JobConfigModel, JobRunModel, type IJobConfig, type IJobRun } from './clickstreamScheduler.model';

/**
 * Runs the clickstream's jobs on the platform scheduler: one cluster tick a
 * minute on the scheduler leader. Each job holds its own lease while it runs
 * (no job ever runs twice at once, across processes), a failed run is retried
 * as configured, a run that would fall outside its window waits for it, and
 * every run — scheduled, manual, retried or skipped — is written to history.
 * A restart marks the runs it interrupted as failed; the jobs are idempotent,
 * so their next run simply carries on.
 */

const TICK_MS = 60_000;
const FIRST_DELAY_MS = 2 * 60_000;
const MINUTE_MS = 60_000;

const conflict = (message: string) => new GraphQLError(message, { extensions: { code: 'CONFLICT' } });

function defaultsOf(job: ClickstreamJobDefinition) {
  return {
    key: job.key,
    environment: clickstreamEnvironment(),
    schedule: { every_minutes: 60, minute: 0, time_of_day: '03:00', weekday: 0, day_of_month: 1, cron: '', ...job.schedule },
    timezone: getAppTimeZone(),
    window_start: job.window?.start ?? '',
    window_end: job.window?.end ?? '',
  };
}

/** Every job has its config row, made with its defaults the first time. */
export async function ensureJobConfigs(now = new Date()): Promise<void> {
  for (const job of CLICKSTREAM_JOBS) {
    const defaults = defaultsOf(job);
    const doc = await JobConfigModel.findOneAndUpdate({ environment: defaults.environment, key: job.key }, { $setOnInsert: defaults }, { upsert: true, new: true });
    if (!doc.next_run_at) await JobConfigModel.updateOne({ _id: doc._id }, { $set: { next_run_at: nextRunAfter(doc.schedule, doc.timezone, now) } });
  }
}

async function takeLease(config: IJobConfig, minutes: number, runId: string): Promise<boolean> {
  const now = new Date();
  const taken = await JobConfigModel.updateOne(
    { _id: config._id, $or: [{ running_until: null }, { running_until: { $lt: now } }] },
    { $set: { running_until: new Date(now.getTime() + (minutes + 5) * MINUTE_MS), running_run_id: runId } }
  );
  return taken.modifiedCount === 1;
}

async function skip(run: IJobRun, reason: string): Promise<IJobRun> {
  run.set({ status: 'SKIPPED', error: reason, completed_at: new Date() });
  await run.save();
  return run;
}

function cancelChecker(runId: string) {
  let last = 0;
  let cancelled = false;
  return async () => {
    if (cancelled || Date.now() - last < 5_000) return cancelled;
    last = Date.now();
    cancelled = (await JobRunModel.exists({ _id: runId, cancel_requested: true })) !== null;
    return cancelled;
  };
}

function statusOf(failed: boolean, cancelled: boolean): IJobRun['status'] {
  if (cancelled) return 'CANCELLED';
  return failed ? 'FAILED' : 'SUCCEEDED';
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error)).slice(0, 2_000);

async function finishRun(config: IJobConfig, run: IJobRun, outcome: { result?: JobResult; error?: unknown }, cancelled: boolean) {
  const now = new Date();
  const failed = outcome.error !== undefined;
  run.set({
    status: statusOf(failed, cancelled),
    completed_at: now,
    duration_ms: now.getTime() - run.started_at.getTime(),
    ...(outcome.result ?? {}),
    error: failed ? messageOf(outcome.error) : '',
  });
  await run.save();
  const retry = failed && !run.dry_run && run.attempt <= config.retry_count;
  const next = retry ? new Date(now.getTime() + config.retry_interval_minutes * MINUTE_MS) : nextRunAfter(config.schedule, config.timezone, now);
  await JobConfigModel.updateOne(
    { _id: config._id },
    { $set: { running_until: null, running_run_id: '', last_run_at: now, next_run_at: next, pending_retries: retry ? run.attempt : 0 } }
  );
  if (failed) logs.server.error('clickstream', `job:${config.key}`, { error: outcome.error, run_id: String(run._id), msg: `Clickstream job ${config.key} failed` });
}

function createRun(config: IJobConfig, trigger: IJobRun['trigger'], options: { dryRun?: boolean; actor?: AuditActorRef }) {
  return JobRunModel.create({
    job_key: config.key, environment: config.environment, trigger, dry_run: options.dryRun === true, attempt: trigger === 'RETRY' ? config.pending_retries + 1 : 1,
    started_at: new Date(), started_by_id: options.actor?.id ?? 'system',
  });
}

/** One run of one job. Scheduled runs respect the switch, the window and the CPU limit; a manual run skips only the window. */
export async function executeJob(config: IJobConfig, trigger: IJobRun['trigger'], options: { dryRun?: boolean; actor?: AuditActorRef } = {}, given?: IJobRun): Promise<IJobRun> {
  const job = JOB_BY_KEY.get(config.key);
  if (!job) throw new Error(`Unknown clickstream job ${config.key}`);
  const run = given ?? (await createRun(config, trigger, options));
  if (job.feature && !(await isServerFeatureOn(job.feature))) return skip(run, `The ${job.feature} switch is off`);
  if (trigger !== 'MANUAL' && !inWindow(config.window_start, config.window_end, config.timezone)) return skip(run, 'Outside its execution window');
  const load = Math.round((os.loadavg()[0] / (os.cpus().length || 1)) * 100);
  if (trigger !== 'MANUAL' && load > config.max_cpu_pct) return skip(run, `CPU load ${load}% is over the job's limit of ${config.max_cpu_pct}%`);
  if (!(await takeLease(config, config.max_duration_minutes, String(run._id)))) return skip(run, 'Another run of this job is in progress');
  const isCancelled = cancelChecker(String(run._id));
  try {
    const result = await job.run({
      dryRun: run.dry_run, batchSize: config.batch_size, deadline: Date.now() + config.max_duration_minutes * MINUTE_MS, isCancelled, now: new Date(), config: await getConfigState(),
    });
    await finishRun(config, run, { result }, await isCancelled());
  } catch (error) {
    await finishRun(config, run, { error }, false);
  }
  return run;
}

/** The leader's minute tick: every enabled job whose time has come, one after another. */
export async function tickClickstreamJobs(now = new Date()): Promise<number> {
  const due = await JobConfigModel.find({ environment: clickstreamEnvironment(), enabled: true, paused: false, next_run_at: { $lte: now } }).sort({ next_run_at: 1 });
  for (const config of due) {
    // A run that skips (window, switch, CPU) waits for the next slot rather than retrying every minute.
    const run = await executeJob(config, config.pending_retries > 0 ? 'RETRY' : 'SCHEDULE');
    if (run.status === 'SKIPPED') await JobConfigModel.updateOne({ _id: config._id, running_until: null }, { $set: { next_run_at: nextRunAfter(config.schedule, config.timezone, now) } });
  }
  return due.length;
}

/** After a restart: leases that lapsed are freed, and runs nobody is working are closed as interrupted. */
export async function recoverInterruptedRuns(now = new Date()): Promise<void> {
  await JobConfigModel.updateMany({ running_until: { $lt: now } }, { $set: { running_until: null, running_run_id: '' } });
  const live = new Set((await JobConfigModel.find({ running_until: { $gte: now } }).select('running_run_id').lean()).map((row) => row.running_run_id));
  // A run younger than two minutes may still be taking its lease.
  const stale = await JobRunModel.find({ status: 'RUNNING', started_at: { $lt: new Date(now.getTime() - 2 * MINUTE_MS) } }).select('_id').lean();
  const interrupted = stale.filter((run) => !live.has(String(run._id))).map((run) => run._id);
  if (interrupted.length > 0) {
    await JobRunModel.updateMany({ _id: { $in: interrupted } }, { $set: { status: 'FAILED', error: 'The server restarted during this run; the next run carries on.', completed_at: now } });
  }
}

/** Run a job now (in the background); answers with the run. */
export async function runJobNow(key: string, dryRun: boolean, actor: AuditActorRef): Promise<IJobRun> {
  const config = await JobConfigModel.findOne({ environment: clickstreamEnvironment(), key });
  if (!config) throw new GraphQLError('Unknown job.', { extensions: { code: 'NOT_FOUND' } });
  if (config.running_until && config.running_until > new Date()) throw conflict('This job is already running.');
  await recordClickstreamAudit({ category: 'SCHEDULER', action: dryRun ? 'dryRunClickstreamJob' : 'runClickstreamJob', actor, scope: { job: key } });
  const run = await createRun(config, 'MANUAL', { dryRun, actor });
  // Worked in the background; the console follows the run by its id.
  executeJob(config, 'MANUAL', { dryRun, actor }, run).catch((error: unknown) => logs.server.error('clickstream', 'runJobNow', { error, job: key }));
  return run;
}

export function startClickstreamScheduler(): () => void {
  return startClusterJob({
    component: 'clickstream',
    operation: 'jobsTick',
    firstDelayMs: FIRST_DELAY_MS,
    intervalMs: TICK_MS,
    run: async () => {
      await ensureJobConfigs();
      await recoverInterruptedRuns();
      await tickClickstreamJobs();
    },
  });
}

