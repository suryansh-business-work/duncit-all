import { JOB_KINDS, JOB_STATUSES } from '@modules/platform/backgroundJob/backgroundJob.model';
import { DATA_CLONE_STATUSES } from '@modules/platform/dataClone/dataClone.model';
import { DB_BACKUP_STATUSES, DB_BACKUP_TRIGGERS } from '@modules/platform/dbBackup/dbBackup.model';
import { sumBy } from './aggregates';
import { consoleLink } from './links';
import { userNames } from './lookups';
import { bucketSeries, type AnalyticsWindow } from './window';
import {
  average,
  breakdown,
  fixedSlices,
  kpi,
  linkEverything,
  mean,
  pct,
  round1,
  tally,
  total,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import {
  latestBackup,
  loadBackups,
  loadClones,
  loadJobs,
  loadRestores,
  type BackupRow,
  type CopyRow,
  type JobGroup,
  type RestoreRow,
} from './backgroundJobs.data';

/**
 * Analytics > Background Jobs: whether the long work behind the consoles gets
 * done. Jobs people started, how many failed and how long they took, whether
 * the database was backed up and when last, and the copies into staging.
 */

const BACKUPS = consoleLink('tech', '/database/backups');
const CLONES = consoleLink('tech', '/database/data-clone');
/** Jobs have no page of their own: they are followed from the header of every console. */
const JOBS = consoleLink('tech', '/');

const DAY_MS = 24 * 60 * 60 * 1000;
const LOWER = { higherIsBetter: false } as const;

interface Period {
  backups: BackupRow[];
  clones: CopyRow[];
  restores: RestoreRow[];
}

async function loadPeriod(from: Date, to: Date): Promise<Period> {
  const [backups, clones, restores] = await Promise.all([
    loadBackups(from, to),
    loadClones(from, to),
    loadRestores(from, to),
  ]);
  return { backups, clones, restores };
}

/** Backups this server took, not archives that were uploaded to it. */
const takenBackups = (rows: readonly BackupRow[]) => rows.filter((row) => row.trigger !== 'UPLOADED');
const withStatus = <T extends { status: string }>(rows: readonly T[], status: string) =>
  rows.filter((row) => row.status === status);
const tookMs = (rows: readonly BackupRow[]) =>
  rows.flatMap((row) => (row.finished_at ? [row.finished_at.getTime() - row.started_at.getTime()] : []));
const startedAt = (row: { started_at: Date }) => row.started_at;

/** Each tile's value for one period, computed identically for both. */
function figures({ backups, clones, restores }: Period) {
  const taken = takenBackups(backups);
  const succeeded = withStatus(taken, 'SUCCEEDED');
  return {
    backups: taken.length,
    success: pct(succeeded.length, succeeded.length + withStatus(taken, 'FAILED').length),
    time: average(tookMs(succeeded)),
    clones: clones.length,
    clones_failed: withStatus(clones, 'FAILED').length,
    restores: restores.length,
  };
}

const jobsOf = (rows: readonly JobGroup[]) => total(rows.map((row) => row.jobs));
const inJobStatus = (rows: readonly JobGroup[], status: string) => rows.filter((row) => row._id.status === status);

/** How long the jobs that ran to the end took, on average. */
function runTime(rows: readonly JobGroup[]) {
  const completed = inJobStatus(rows, 'COMPLETED');
  return mean(total(completed.map((row) => row.run_ms)), jobsOf(completed));
}

function jobKpis(jobs: readonly JobGroup[]): AnalyticsKpi[] {
  const running = jobsOf(inJobStatus(jobs, 'RUNNING'));
  return [
    kpi('job_running', running, null, { link: JOBS }),
    kpi('job_finished', jobsOf(jobs) - running, null, { link: JOBS }),
    kpi('job_failed', jobsOf(inJobStatus(jobs, 'FAILED')), null, { ...LOWER, link: JOBS }),
    kpi('job_run_time', runTime(jobs), null, { ...LOWER, format: 'DURATION', link: JOBS }),
  ];
}

/** The age and size of the newest good backup. With none there is no date to count from, so no tile. */
function latestKpis(latest: BackupRow | null, now: Date): AnalyticsKpi[] {
  if (!latest) return [];
  const takenAt = latest.finished_at ?? latest.started_at;
  return [
    kpi('job_backup_age', round1((now.getTime() - takenAt.getTime()) / DAY_MS), null, { ...LOWER, format: 'DAYS' }),
    kpi('job_backup_size', latest.size_bytes, null, { format: 'BYTES' }),
  ];
}

function copyKpis(current: Period, previous: Period, latest: BackupRow | null): AnalyticsKpi[] {
  const now = figures(current);
  const before = figures(previous);
  return [
    kpi('job_backups', now.backups, before.backups),
    kpi('job_backup_success', now.success, before.success, { format: 'PERCENT' }),
    ...latestKpis(latest, new Date()),
    kpi('job_backup_time', now.time, before.time, { ...LOWER, format: 'DURATION' }),
    kpi('job_clones', now.clones, before.clones, { link: CLONES }),
    kpi('job_clones_failed', now.clones_failed, before.clones_failed, { ...LOWER, link: CLONES }),
    kpi('job_restores', now.restores, before.restores, LOWER),
  ];
}

function copyTrends({ backups, clones, restores }: Period, window: AnalyticsWindow): AnalyticsTrend[] {
  const taken = takenBackups(backups);
  const succeeded = withStatus(taken, 'SUCCEEDED');
  const perBucket = (rows: readonly { started_at: Date }[]) =>
    bucketSeries(rows, startedAt, window, (inBucket) => inBucket.length);
  const sizes = bucketSeries(succeeded, startedAt, window, (inBucket) =>
    Math.round(average(inBucket.map((row) => row.size_bytes)))
  );
  return [
    trend('job_backups', window, [
      { key: 'job_backups_succeeded', values: perBucket(succeeded) },
      { key: 'job_backups_failed', values: perBucket(withStatus(taken, 'FAILED')) },
    ]),
    trend('job_backup_sizes', window, [{ key: 'job_avg_backup_size', values: sizes }], 'BYTES'),
    trend('job_copies', window, [
      { key: 'job_clones', values: perBucket(clones) },
      { key: 'job_restores', values: perBucket(restores) },
    ]),
  ];
}

function jobBreakdowns(jobs: readonly JobGroup[], { backups, clones }: Period): AnalyticsBreakdown[] {
  const live = { scope: 'ALL_TIME', link: JOBS } as const;
  const count = (row: JobGroup) => row.jobs;
  const statusOf = (row: { status: string }) => row.status;
  return [
    breakdown('job_by_kind', fixedSlices(JOB_KINDS, sumBy(jobs, (row) => row._id.kind, count)), live),
    breakdown('job_by_status', fixedSlices(JOB_STATUSES, sumBy(jobs, (row) => row._id.status, count)), {
      ...live,
      ordered: true,
    }),
    breakdown('job_backup_status', fixedSlices(DB_BACKUP_STATUSES, tally(takenBackups(backups).map(statusOf))), {
      ordered: true,
    }),
    breakdown('job_backup_trigger', fixedSlices(DB_BACKUP_TRIGGERS, tally(backups.map((row) => row.trigger)))),
    breakdown('job_clone_status', fixedSlices(DATA_CLONE_STATUSES, tally(clones.map(statusOf))), {
      ordered: true,
      link: CLONES,
    }),
  ];
}

/** The ten people with the most jobs on record, and how those jobs ended. */
async function peopleLeaderboard(jobs: readonly JobGroup[]): Promise<AnalyticsLeaderboard> {
  const ranked = [...sumBy(jobs, (row) => row._id.actor, (row) => row.jobs).entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10);
  const names = await userNames(ranked.map(([id]) => id));
  return {
    key: 'job_people',
    columns: [
      { key: 'job_started', format: 'COUNT' },
      { key: 'job_completed', format: 'COUNT' },
      { key: 'job_failed', format: 'COUNT' },
      { key: 'job_rows', format: 'COUNT' },
      { key: 'job_run_time', format: 'DURATION' },
    ],
    link: JOBS,
    rows: ranked.map(([id, started]) => {
      const own = jobs.filter((row) => row._id.actor === id);
      return {
        id,
        // A person whose account is gone is still the one that started them.
        name: names.get(id) || id,
        caption: null,
        link: null,
        values: [
          started,
          jobsOf(inJobStatus(own, 'COMPLETED')),
          jobsOf(inJobStatus(own, 'FAILED')),
          total(own.map((row) => row.rows)),
          runTime(own),
        ],
      };
    }),
  };
}

export async function backgroundJobsAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const [jobs, current, previous, latest] = await Promise.all([
    loadJobs(),
    loadPeriod(window.from, window.to),
    loadPeriod(window.prevFrom, window.prevTo),
    latestBackup(),
  ]);
  return linkEverything(
    {
      kpis: [...jobKpis(jobs), ...copyKpis(current, previous, latest)],
      trends: copyTrends(current, window),
      breakdowns: jobBreakdowns(jobs, current),
      leaderboard: await peopleLeaderboard(jobs),
    },
    BACKUPS
  );
}
