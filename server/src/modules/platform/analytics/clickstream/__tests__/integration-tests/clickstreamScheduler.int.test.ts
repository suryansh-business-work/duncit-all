import { Types } from 'mongoose';
import { forgetConfigState } from '../../config/clickstreamConfig.store';
import { CLICKSTREAM_JOBS, JOB_BY_KEY } from '../../scheduler/clickstreamJobs';
import type { ClickstreamJobDefinition } from '../../scheduler/clickstreamJobs.types';
import { ensureJobConfigs, executeJob, recoverInterruptedRuns } from '../../scheduler/clickstreamScheduler.service';
import { JobConfigModel, JobRunModel, type IJobConfig } from '../../scheduler/clickstreamScheduler.model';

/**
 * The clickstream jobs on the platform scheduler: a config row per job, runs
 * skipped while their switch is off, one run at a time per job (the lease),
 * retries after a failure, and runs a restart interrupted closed as failed.
 */

const MINUTE = 60_000;
const NOW = new Date('2026-12-02T10:00:00Z');

/** A job with no switch and no window, whose run each test replaces. */
const FREE_JOB = 'storage_threshold_monitoring';

const jobDefinition = (key: string): ClickstreamJobDefinition => {
  const job = JOB_BY_KEY.get(key);
  if (!job) throw new Error(`No job ${key}`);
  return job;
};

async function configOf(key: string): Promise<IJobConfig> {
  const config = await JobConfigModel.findOne({ environment: 'staging', key });
  if (!config) throw new Error(`No config for ${key}`);
  return config;
}

const result = { processed: 5, deleted: 2, failed: 0, bytes_recovered: 1_024, details: { note: 'ok' } };

beforeAll(async () => {
  await JobConfigModel.createIndexes();
});

beforeEach(async () => {
  forgetConfigState();
  await ensureJobConfigs(NOW);
});

afterEach(() => jest.restoreAllMocks());

describe('ensureJobConfigs', () => {
  it('makes one config row per job, each with its next run, and is safe to run again', async () => {
    expect(CLICKSTREAM_JOBS).toHaveLength(17);
    const configs = await JobConfigModel.find({ environment: 'staging' }).lean();
    expect(configs).toHaveLength(17);
    expect(new Set(configs.map((config) => config.key))).toEqual(new Set(CLICKSTREAM_JOBS.map((job) => job.key)));
    for (const config of configs) expect(config.next_run_at?.getTime()).toBeGreaterThan(NOW.getTime());

    const edited = new Date(NOW.getTime() + 999 * MINUTE);
    await JobConfigModel.updateOne({ key: FREE_JOB }, { $set: { next_run_at: edited } });
    await ensureJobConfigs(NOW);
    expect(await JobConfigModel.countDocuments()).toBe(17);
    expect((await configOf(FREE_JOB)).next_run_at).toEqual(edited);
  });

  it('starts each job with its own schedule and window', async () => {
    const cleanup = await configOf('expired_data_cleanup');
    expect(cleanup.schedule).toMatchObject({ kind: 'DAILY', time_of_day: '02:30' });
    expect([cleanup.window_start, cleanup.window_end]).toEqual(['02:00', '06:00']);
    expect((await configOf('heatmap_aggregation')).schedule).toMatchObject({ kind: 'EVERY_MINUTES', every_minutes: 30 });
  });
});

describe('executeJob', () => {
  it('skips a run while the job’s switch is off, and writes the skip down', async () => {
    // Threshold-Based Cleanup is off by default.
    const run = await executeJob(await configOf('storage_quota_enforcement'), 'MANUAL');
    expect(run).toMatchObject({ status: 'SKIPPED', error: 'The threshold_cleanup switch is off' });
    expect(await JobRunModel.countDocuments({ job_key: 'storage_quota_enforcement', status: 'SKIPPED' })).toBe(1);
  });

  it('runs a job, records what it did and frees its lease', async () => {
    const work = jest.spyOn(jobDefinition(FREE_JOB), 'run').mockResolvedValue(result);
    const run = await executeJob(await configOf(FREE_JOB), 'MANUAL', { actor: { id: 'staff-1', kind: 'HUMAN' } });

    expect(work).toHaveBeenCalledTimes(1);
    expect(work.mock.calls[0][0]).toMatchObject({ dryRun: false, batchSize: 5_000 });
    const saved = await JobRunModel.findById(run._id).lean();
    expect(saved).toMatchObject({ status: 'SUCCEEDED', trigger: 'MANUAL', processed: 5, deleted: 2, bytes_recovered: 1_024, details: { note: 'ok' }, error: '', started_by_id: 'staff-1' });
    const config = await configOf(FREE_JOB);
    expect(config.running_until).toBeNull();
    expect(config.last_run_at).not.toBeNull();
    expect(config.pending_retries).toBe(0);
  });

  it('never runs a job twice at once: a second run finds the lease taken', async () => {
    const work = jest.spyOn(jobDefinition(FREE_JOB), 'run').mockResolvedValue(result);
    await JobConfigModel.updateOne({ key: FREE_JOB }, { $set: { running_until: new Date(Date.now() + 10 * MINUTE), running_run_id: new Types.ObjectId().toHexString() } });

    const run = await executeJob(await configOf(FREE_JOB), 'MANUAL');

    expect(run).toMatchObject({ status: 'SKIPPED', error: 'Another run of this job is in progress' });
    expect(work).not.toHaveBeenCalled();
  });

  it('takes over a lease that has lapsed', async () => {
    jest.spyOn(jobDefinition(FREE_JOB), 'run').mockResolvedValue(result);
    await JobConfigModel.updateOne({ key: FREE_JOB }, { $set: { running_until: new Date(Date.now() - MINUTE) } });
    expect((await executeJob(await configOf(FREE_JOB), 'MANUAL')).status).toBe('SUCCEEDED');
  });

  it('schedules a retry after a failure, up to the retry count, then waits for the schedule', async () => {
    jest.spyOn(jobDefinition(FREE_JOB), 'run').mockRejectedValue(new Error('disk full'));
    // Scheduled and retried runs also skip while the host is busy; this test is about retries, not the CI runner's load.
    await JobConfigModel.updateOne({ key: FREE_JOB }, { $set: { max_cpu_pct: 1_000_000 } });

    const first = await executeJob(await configOf(FREE_JOB), 'SCHEDULE');
    expect(first).toMatchObject({ status: 'FAILED', error: 'disk full', attempt: 1 });
    let config = await configOf(FREE_JOB);
    expect(config.pending_retries).toBe(1);
    expect(config.running_until).toBeNull();
    const retryAt = config.next_run_at?.getTime() ?? 0;
    expect(retryAt - (config.last_run_at?.getTime() ?? 0)).toBe(15 * MINUTE);

    expect(await executeJob(config, 'RETRY')).toMatchObject({ status: 'FAILED', attempt: 2, trigger: 'RETRY' });
    config = await configOf(FREE_JOB);
    expect(config.pending_retries).toBe(2);

    expect(await executeJob(config, 'RETRY')).toMatchObject({ status: 'FAILED', attempt: 3 });
    config = await configOf(FREE_JOB);
    expect(config.pending_retries).toBe(0);
    // Back on its every-10-minutes schedule rather than the 15-minute retry interval.
    expect((config.next_run_at?.getTime() ?? 0) - (config.last_run_at?.getTime() ?? 0)).toBeLessThanOrEqual(10 * MINUTE);
  });

  it('never retries a failed dry run', async () => {
    jest.spyOn(jobDefinition(FREE_JOB), 'run').mockRejectedValue(new Error('boom'));
    await executeJob(await configOf(FREE_JOB), 'MANUAL', { dryRun: true });
    expect((await configOf(FREE_JOB)).pending_retries).toBe(0);
  });

  it('refuses a job it does not know', async () => {
    const config = await configOf(FREE_JOB);
    config.key = 'no_such_job';
    await expect(executeJob(config, 'MANUAL')).rejects.toThrow('Unknown clickstream job no_such_job');
  });
});

describe('recoverInterruptedRuns', () => {
  it('frees lapsed leases and closes runs nobody is working, sparing young and leased ones', async () => {
    const now = new Date();
    const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * MINUTE);
    const [orphan, young, leased] = await JobRunModel.create([
      { job_key: FREE_JOB, environment: 'staging', started_at: at(10) },
      { job_key: FREE_JOB, environment: 'staging', started_at: at(1) },
      { job_key: 'heatmap_aggregation', environment: 'staging', started_at: at(10) },
    ]);
    await JobConfigModel.updateOne({ key: 'heatmap_aggregation' }, { $set: { running_until: new Date(now.getTime() + 10 * MINUTE), running_run_id: String(leased._id) } });
    await JobConfigModel.updateOne({ key: FREE_JOB }, { $set: { running_until: at(5), running_run_id: String(orphan._id) } });

    await recoverInterruptedRuns(now);

    expect(await JobRunModel.findById(orphan._id).lean()).toMatchObject({ status: 'FAILED', error: 'The server restarted during this run; the next run carries on.' });
    expect((await JobRunModel.findById(young._id).lean())?.status).toBe('RUNNING');
    expect((await JobRunModel.findById(leased._id).lean())?.status).toBe('RUNNING');
    expect(await configOf(FREE_JOB)).toMatchObject({ running_until: null, running_run_id: '' });
    expect((await configOf('heatmap_aggregation')).running_run_id).toBe(String(leased._id));
  });
});
