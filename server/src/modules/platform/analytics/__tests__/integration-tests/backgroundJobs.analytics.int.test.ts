/**
 * Analytics > Background Jobs against a real database: the jobs still on
 * record, the backups this server took and the newest good one, restores, and
 * copies into staging.
 */
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { BackgroundJobModel } from '@modules/platform/backgroundJob/backgroundJob.model';
import { DataCloneJobModel } from '@modules/platform/dataClone/dataClone.model';
import { DbBackupModel, DbRestoreModel } from '@modules/platform/dbBackup/dbBackup.model';
import { backgroundJobsAnalytics } from '../../entity/backgroundJobs.analytics';
import { dayKeyIn, resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const MIN = 60_000;
const MB = 1024 * 1024;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const after = (at: Date, ms: number) => new Date(at.getTime() + ms);
const window = resolveWindow(30, NOW);

const id = () => new Types.ObjectId();
const [RIYA, REMOVED] = [id(), id()];

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((k) => k.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((page.breakdowns.find((b) => b.key === key)?.slices ?? []).map((s) => [s.key, s.value]));
const series = (page: EntityAnalyticsSections, trend: string, key: string) =>
  page.trends.find((t) => t.key === trend)?.series.find((s) => s.key === key)?.values ?? [];
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

const job = (kind: string, status: string, actor: Types.ObjectId | string, at: Date, ranMs: number | null, succeeded = 0) => ({
  kind, status, succeeded, failed: 0, total: succeeded, label: 'secret label',
  actor: { id: String(actor), email: 'staff@duncit.test', roles: [] },
  created_at: at, finished_at: ranMs === null ? null : after(at, ranMs),
});
const backup = (status: string, trigger: string, at: Date, ranMs: number | null, size_bytes = 0) => ({
  status, trigger, size_bytes, database: 'duncit', started_at: at, finished_at: ranMs === null ? null : after(at, ranMs),
});
const clone = (status: string, started_at: Date) => ({
  status, started_at, source_database: 'prod', target_database: 'staging',
});

async function seedJobs() {
  await UserModel.collection.insertMany([{ _id: RIYA, profile: { first_name: 'Riya', last_name: 'Sen' } }] as never[]);
  await BackgroundJobModel.collection.insertMany([
    job('BULK_DELETE', 'COMPLETED', RIYA, ago(1), 2 * MIN, 40),
    job('BULK_DELETE', 'COMPLETED', RIYA, ago(2), 4 * MIN, 10),
    job('AI_TRANSLATE', 'FAILED', RIYA, ago(3), 30 * MIN, 5),
    job('AI_TRANSLATE', 'RUNNING', RIYA, ago(0), null, 3),
    job('MEDIA_ORGANIZE', 'CANCELLED', REMOVED, ago(1), MIN),
  ] as never[]);
}

async function seedCopies() {
  await DbBackupModel.collection.insertMany([
    backup('SUCCEEDED', 'SCHEDULED', ago(2), 10 * MIN, 300 * MB),
    backup('SUCCEEDED', 'MANUAL', ago(3), 20 * MIN, 100 * MB),
    backup('FAILED', 'SCHEDULED', ago(4), MIN),
    backup('RUNNING', 'MANUAL', ago(0), null),
    // Sent in from elsewhere: newer than any backup taken here, and not one of them.
    backup('SUCCEEDED', 'UPLOADED', ago(1), MIN, 900 * MB),
    backup('SUCCEEDED', 'SCHEDULED', ago(40), 30 * MIN, 50 * MB),
    backup('FAILED', 'SCHEDULED', ago(41), MIN),
    backup('SUCCEEDED', 'SCHEDULED', ago(70), MIN, 10 * MB),
  ] as never[]);
  await DbRestoreModel.collection.insertMany([
    { status: 'SUCCEEDED', started_at: ago(5), backup_id: id(), backup_file: 'a' },
    { status: 'FAILED', started_at: ago(70), backup_id: id(), backup_file: 'b' },
  ] as never[]);
  await DataCloneJobModel.collection.insertMany([
    clone('SUCCEEDED', ago(1)),
    clone('FAILED', ago(2)),
    clone('RUNNING', ago(0)),
    clone('SUCCEEDED', ago(45)),
    clone('FAILED', ago(80)),
  ] as never[]);
}

describe('backgroundJobsAnalytics', () => {
  it('counts the jobs on record and how long the completed ones took', async () => {
    await seedJobs();
    const page = await backgroundJobsAnalytics(window);

    expect(kpi(page, 'job_running')).toMatchObject({ value: 1, previous: null });
    expect(kpi(page, 'job_finished')).toMatchObject({ value: 4, previous: null });
    expect(kpi(page, 'job_failed')).toMatchObject({ value: 1, previous: null, higher_is_better: false });
    // The failed job's half hour is not a job that ran to the end.
    expect(kpi(page, 'job_run_time')).toMatchObject({ value: 3 * MIN, previous: null, format: 'DURATION' });
    expect(slices(page, 'job_by_kind')).toEqual({
      BULK_DELETE: 2, AI_TRANSLATE: 2, MEDIA_ORGANIZE: 1, EMAIL_VERIFY: 0, LEAD_QUALITY_RECALC: 0, LEAD_DISCOVERY: 0, CLICKSTREAM_DELETE: 0, STRATEGIC_RESEARCH: 0,
    });
    expect(slices(page, 'job_by_status')).toEqual({ RUNNING: 1, COMPLETED: 2, FAILED: 1, CANCELLED: 1 });
  });

  it('counts backups, restores and copies in both periods', async () => {
    await seedCopies();
    const page = await backgroundJobsAnalytics(window);

    expect(kpi(page, 'job_backups')).toMatchObject({ value: 4, previous: 2 });
    // Two of the three that ended; the running one has not failed.
    expect(kpi(page, 'job_backup_success')).toMatchObject({ value: 66.7, previous: 50, format: 'PERCENT' });
    expect(kpi(page, 'job_backup_time')).toMatchObject({ value: 15 * MIN, previous: 30 * MIN, format: 'DURATION' });
    expect(kpi(page, 'job_clones')).toMatchObject({ value: 3, previous: 1 });
    expect(kpi(page, 'job_clones_failed')).toMatchObject({ value: 1, previous: 0, higher_is_better: false });
    expect(kpi(page, 'job_restores')).toMatchObject({ value: 1, previous: 0 });
    expect(slices(page, 'job_backup_status')).toEqual({ RUNNING: 1, SUCCEEDED: 2, FAILED: 1 });
    expect(slices(page, 'job_backup_trigger')).toEqual({ SCHEDULED: 2, MANUAL: 2, UPLOADED: 1 });
    expect(slices(page, 'job_clone_status')).toEqual({ RUNNING: 1, SUCCEEDED: 1, FAILED: 1 });
  });

  it('reads the age and size of the newest backup taken here', async () => {
    await seedCopies();
    const page = await backgroundJobsAnalytics(window);

    // Started two days and an hour ago, done ten minutes later.
    expect(kpi(page, 'job_backup_age')).toMatchObject({ value: 2, previous: null, format: 'DAYS', higher_is_better: false });
    expect(kpi(page, 'job_backup_size')).toMatchObject({ value: 300 * MB, previous: null, format: 'BYTES' });
  });

  it('counts the age from the start when the end was not recorded', async () => {
    await DbBackupModel.collection.insertMany([backup('SUCCEEDED', 'MANUAL', ago(5), null, MB)] as never[]);
    const page = await backgroundJobsAnalytics(window);
    expect(kpi(page, 'job_backup_age')?.value).toBe(5);
    expect(kpi(page, 'job_backup_time')?.value).toBe(0);
  });

  it('draws backups, their size and the copies per day', async () => {
    await seedCopies();
    const page = await backgroundJobsAnalytics(window);
    const at = (days: number) => window.buckets.indexOf(dayKeyIn(ago(days), window.zone));

    expect(sum(series(page, 'job_backups', 'job_backups_succeeded'))).toBe(2);
    expect(series(page, 'job_backups', 'job_backups_failed')[at(4)]).toBe(1);
    expect(series(page, 'job_backup_sizes', 'job_avg_backup_size')[at(2)]).toBe(300 * MB);
    expect(sum(series(page, 'job_backup_sizes', 'job_avg_backup_size'))).toBe(400 * MB);
    expect(sum(series(page, 'job_copies', 'job_clones'))).toBe(3);
    expect(series(page, 'job_copies', 'job_restores')[at(5)]).toBe(1);
  });

  it('ranks the people with jobs on record, by name and never by email', async () => {
    await seedJobs();
    const page = await backgroundJobsAnalytics(window);

    expect(page.leaderboard?.rows).toEqual([
      { id: RIYA.toHexString(), name: 'Riya Sen', caption: null, link: null, values: [4, 2, 1, 58, 3 * MIN] },
      // Their account is gone, so they are listed by id.
      { id: REMOVED.toHexString(), name: REMOVED.toHexString(), caption: null, link: null, values: [1, 0, 0, 0, 0] },
    ]);
    const text = JSON.stringify(page);
    expect(text).not.toContain('staff@duncit.test');
    expect(text).not.toContain('secret label');
  });

  it('breaks a tie between people by id', async () => {
    const [a, b] = [id(), id()].sort((x, y) => x.toHexString().localeCompare(y.toHexString()));
    await BackgroundJobModel.collection.insertMany([
      job('BULK_DELETE', 'COMPLETED', b, ago(1), MIN),
      job('BULK_DELETE', 'COMPLETED', a, ago(1), MIN),
    ] as never[]);
    const rows = (await backgroundJobsAnalytics(window)).leaderboard?.rows ?? [];
    expect(rows.map((row) => row.id)).toEqual([a.toHexString(), b.toHexString()]);
  });

  it('links every widget to the Tech console', async () => {
    const page = await backgroundJobsAnalytics(window);
    expect(page.link).toEqual({ surface: 'tech', path: '/database/backups' });
    expect(kpi(page, 'job_clones')?.link).toEqual({ surface: 'tech', path: '/database/data-clone' });
    expect(kpi(page, 'job_running')?.link).toEqual({ surface: 'tech', path: '/' });
    const widgets = [...page.kpis, ...page.trends, ...page.breakdowns, page.leaderboard];
    expect(widgets.every((widget) => widget?.link)).toBe(true);
  });

  it('reads an empty database as zeros, with no backup to age', async () => {
    const page = await backgroundJobsAnalytics(window);
    expect(page.kpis).toHaveLength(10);
    expect(kpi(page, 'job_backup_age')).toBeUndefined();
    expect(kpi(page, 'job_backup_size')).toBeUndefined();
    expect(page.kpis.every((k) => k.value === 0)).toBe(true);
    expect(page.breakdowns.every((b) => b.slices.every((s) => s.value === 0))).toBe(true);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
