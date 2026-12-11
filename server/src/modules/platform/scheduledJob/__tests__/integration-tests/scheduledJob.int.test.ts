/**
 * The scheduled-job run log against a real database: what one run writes,
 * how the counters and the last-20 list move, what is masked, and what
 * the scheduledJobs query and tech_scheduled_jobs read back.
 */
import { logs } from '@observability/log';
import { RECENT_RUNS, ScheduledJobRunModel } from '../../scheduledJob.model';
import { recordScheduledJobRun, runErrorText } from '../../scheduledJob.recorder';
import { isOverdue, listScheduledJobs } from '../../scheduledJob.service';

const MINUTE = 60_000;
const coin = { component: 'coin-expiry', operation: 'sweep', intervalMs: MINUTE };
const at = (minutes: number) => new Date(Date.UTC(2026, 11, 11, 10, minutes));

const row = () => ScheduledJobRunModel.findOne({ component: 'coin-expiry', operation: 'sweep' }).lean();

describe('recordScheduledJobRun', () => {
  it('creates the job row on its first run, with how long it took', async () => {
    await recordScheduledJobRun(coin, at(0), undefined, new Date(at(0).getTime() + 1_500));
    expect(await row()).toMatchObject({
      interval_ms: MINUTE,
      runs: 1,
      failures: 0,
      consecutive_failures: 0,
      last_ok: true,
      last_duration_ms: 1_500,
      last_started_at: at(0),
      last_ok_at: new Date(at(0).getTime() + 1_500),
      last_failed_at: null,
      last_error: null,
      recent: [{ started_at: at(0), duration_ms: 1_500, ok: true, error: null }],
    });
  });

  it('counts failures in a row, keeps the last error after a success and resets the streak', async () => {
    await recordScheduledJobRun(coin, at(0), new Error('Mongo is down'), at(1));
    await recordScheduledJobRun(coin, at(1), new Error('still down'), at(2));
    expect(await row()).toMatchObject({ runs: 2, failures: 2, consecutive_failures: 2, last_ok: false, last_error: 'still down', last_failed_at: at(2), last_ok_at: null });
    await recordScheduledJobRun(coin, at(2), undefined, at(3));
    expect(await row()).toMatchObject({ runs: 3, failures: 2, consecutive_failures: 0, last_ok: true, last_ok_at: at(3), last_error: 'still down', last_failed_at: at(2) });
  });

  it(`keeps only the last ${RECENT_RUNS} runs, oldest first`, async () => {
    for (let minute = 0; minute < RECENT_RUNS + 5; minute += 1) await recordScheduledJobRun(coin, at(minute), undefined, at(minute));
    const saved = await row();
    expect(saved?.runs).toBe(RECENT_RUNS + 5);
    expect(saved?.recent).toHaveLength(RECENT_RUNS);
    expect(saved?.recent[0].started_at).toEqual(at(5));
    expect(saved?.recent.at(-1)?.started_at).toEqual(at(RECENT_RUNS + 4));
  });

  it('masks emails, phone numbers and secrets in what a failed run says, and cuts it short', async () => {
    await recordScheduledJobRun(coin, at(0), new Error('send to asha@example.com / 9876543210 with sk-abcdefghijklmnop failed'), at(1));
    expect((await row())?.last_error).toBe('send to [email] / [phone] with [secret] failed');
    expect(runErrorText('plain string rejection')).toBe('plain string rejection');
    expect(runErrorText(new Error('x'.repeat(800)))).toMatch(/^x{500}… \(\+300 chars\)$/);
  });

  it('stamps the finish time itself when none is given', async () => {
    const before = Date.now();
    await recordScheduledJobRun(coin, at(0), undefined);
    expect((await row())?.last_finished_at.getTime()).toBeGreaterThanOrEqual(before);
  });

  it('logs a warning and does not throw when the row cannot be written', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    jest.spyOn(ScheduledJobRunModel, 'updateOne').mockRejectedValueOnce(new Error('write refused'));
    await expect(recordScheduledJobRun(coin, at(0), undefined, at(1))).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith('scheduled-jobs', 'record', expect.objectContaining({ msg: 'could not record a run of coin-expiry/sweep' }));
    expect(await row()).toBeNull();
  });
});

describe('listScheduledJobs', () => {
  const now = at(30);

  beforeEach(async () => {
    // Worked a minute ago; failed last time; worked but nothing for 10 minutes on a 1-minute interval.
    await recordScheduledJobRun({ component: 'a-ok', operation: 'tick', intervalMs: MINUTE }, at(29), undefined, at(29));
    await recordScheduledJobRun({ component: 'b-failing', operation: 'send', intervalMs: MINUTE }, at(29), new Error('429 from Meta'), at(29));
    await recordScheduledJobRun({ component: 'c-stalled', operation: 'sync', intervalMs: MINUTE }, at(20), undefined, at(20));
  });

  it('lists every job by component with ISO times and whether it is overdue', async () => {
    const jobs = await listScheduledJobs(false, now);
    expect(jobs.map((job) => job.component)).toEqual(['a-ok', 'b-failing', 'c-stalled']);
    expect(jobs[0]).toMatchObject({
      operation: 'tick',
      last_ok: true,
      overdue: false,
      last_finished_at: at(29).toISOString(),
      last_ok_at: at(29).toISOString(),
      last_failed_at: null,
      last_error: null,
      recent: [{ started_at: at(29).toISOString(), duration_ms: 0, ok: true, error: null }],
    });
    expect(jobs[1]).toMatchObject({ last_ok: false, last_error: '429 from Meta', last_failed_at: at(29).toISOString(), last_ok_at: null, overdue: false });
    expect(jobs[2]).toMatchObject({ last_ok: true, overdue: true });
  });

  it('keeps only the jobs that failed last or are overdue when asked', async () => {
    expect((await listScheduledJobs(true, now)).map((job) => job.component)).toEqual(['b-failing', 'c-stalled']);
  });

  it('answers an empty list before any job has run', async () => {
    await ScheduledJobRunModel.deleteMany({});
    expect(await listScheduledJobs(false, now)).toEqual([]);
    expect(await listScheduledJobs(true)).toEqual([]);
  });
});

describe('isOverdue', () => {
  it('is true only past twice the interval since the last run finished', () => {
    const job = { interval_ms: MINUTE, last_finished_at: at(0) };
    expect(isOverdue(job, at(2))).toBe(false);
    expect(isOverdue(job, new Date(at(2).getTime() + 1))).toBe(true);
  });
});
