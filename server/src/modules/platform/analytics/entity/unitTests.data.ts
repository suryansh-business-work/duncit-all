import {
  FINISHED_UNIT_RUN_STATUSES,
  UnitTestRunModel,
  type IUnitCoverageMetric,
  type UnitTestWorkspaceStatus,
} from '@modules/platform/unitTestRun/unitTestRun.model';
import { inRange, type AnalyticsWindow } from './window';
import { perDay, tallyOf, type PeriodDayKey, type Tally } from './aggregates';
import { mean, pct, total } from './shapes';

/**
 * What the Unit Tests analytics page reads: every run of the unit suites CI
 * reported, counted by when it was recorded, the way Tests > Unit Tests > Runs
 * lists them, and what each workspace's suites did in them.
 */

const sumWhen = (condition: object) => ({ $sum: { $cond: [condition, 1, 0] } });
const isStatus = (status: string) => ({ $eq: ['$status', status] });
/** A finished run that says how long it took. */
const TIMED = { $and: [{ $in: ['$status', FINISHED_UNIT_RUN_STATUSES] }, { $gt: ['$duration_ms', null] }] };

export interface UnitRunDay {
  _id: PeriodDayKey;
  runs: number;
  passed: number;
  failed: number;
  cancelled: number;
  tests: number;
  tests_passed: number;
  tests_failed: number;
  tests_skipped: number;
  suites_failed: number;
  timed: number;
  duration: number;
}

export const loadUnitRuns = (window: AnalyticsWindow) =>
  UnitTestRunModel.aggregate<UnitRunDay>(
    perDay('created_at', window, {
      runs: { $sum: 1 },
      passed: sumWhen(isStatus('PASSED')),
      failed: sumWhen(isStatus('FAILED')),
      cancelled: sumWhen(isStatus('CANCELLED')),
      tests: { $sum: '$totals.tests' },
      tests_passed: { $sum: '$totals.passed' },
      tests_failed: { $sum: '$totals.failed' },
      tests_skipped: { $sum: '$totals.skipped' },
      suites_failed: { $sum: '$totals.suites_failed' },
      timed: sumWhen(TIMED),
      duration: { $sum: { $cond: [TIMED, '$duration_ms', 0] } },
    })
  );

/** The period's runs by how they ended, what started them, which workflow and which branch. */
export async function loadUnitMix(from: Date, to: Date) {
  const [mix] = await UnitTestRunModel.aggregate<{
    status: Tally[];
    trigger: Tally[];
    workflow: Tally[];
    branch: Tally[];
  }>([
    { $match: { created_at: inRange(from, to) } },
    { $project: { status: 1, trigger: 1, workflow: 1, branch: 1 } },
    {
      $facet: {
        status: [tallyOf('$status')],
        trigger: [tallyOf('$trigger')],
        workflow: [tallyOf('$workflow')],
        branch: [tallyOf('$branch')],
      },
    },
  ]);
  return mix;
}

/** Line coverage of the newest finished run by then that measured any; null before there is one. */
export async function lineCoverageAt(before: Date): Promise<number | null> {
  const run = await UnitTestRunModel.findOne({
    status: { $in: FINISHED_UNIT_RUN_STATUSES },
    finished_at: { $lt: before },
    lines_pct: { $ne: null },
  })
    .sort({ finished_at: -1 })
    .select('lines_pct')
    .lean<{ lines_pct: number } | null>();
  return run?.lines_pct ?? null;
}

/* ------------------------------- workspaces ------------------------------ */

/** One workspace's results of one status, summed over the period's runs. */
export interface WorkspaceGroup {
  _id: { name: string; status: UnitTestWorkspaceStatus };
  count: number;
  failed_tests: number;
  duration: number;
  /** The newest of them, and the line coverage it carried. */
  last_at: Date;
  lines: IUnitCoverageMetric | null;
}

/** One pass over the workspace results of the period's runs, oldest run first. */
export const loadWorkspaceGroups = (from: Date, to: Date) =>
  UnitTestRunModel.aggregate<WorkspaceGroup>([
    { $match: { created_at: inRange(from, to) } },
    { $sort: { created_at: 1 } },
    { $project: { created_at: 1, workspaces: 1 } },
    { $unwind: '$workspaces' },
    {
      $group: {
        _id: { name: '$workspaces.name', status: '$workspaces.status' },
        count: { $sum: 1 },
        failed_tests: { $sum: '$workspaces.failed' },
        duration: { $sum: '$workspaces.duration_ms' },
        last_at: { $last: '$created_at' },
        lines: { $last: '$workspaces.coverage.lines' },
      },
    },
  ]);

export interface WorkspaceFigures {
  name: string;
  runs: number;
  failed_runs: number;
  pass_rate: number;
  failed_tests: number;
  avg_duration: number;
  /** Its newest line coverage in the period; null when nothing was measured. */
  coverage: number | null;
}

/** REUSED carries another run's results and NO_TESTS has none, so neither ran the suites. */
const RAN: ReadonlySet<UnitTestWorkspaceStatus> = new Set(['PASSED', 'FAILED', 'ERROR']);

/** The newest coverage that measured anything. A result reused from an earlier run still carries it. */
function newestCoverage(groups: readonly WorkspaceGroup[]): number | null {
  const measured = groups.flatMap(({ lines, last_at }) => (lines && lines.total > 0 ? [{ lines, last_at }] : []));
  measured.sort((a, b) => b.last_at.getTime() - a.last_at.getTime());
  const newest = measured.at(0);
  return newest ? pct(newest.lines.covered, newest.lines.total) : null;
}

function figuresOf(name: string, groups: readonly WorkspaceGroup[]): WorkspaceFigures {
  const ran = groups.filter((group) => RAN.has(group._id.status));
  const runs = total(ran.map((group) => group.count));
  const passed = total(ran.filter((group) => group._id.status === 'PASSED').map((group) => group.count));
  return {
    name,
    runs,
    failed_runs: runs - passed,
    pass_rate: pct(passed, runs),
    failed_tests: total(ran.map((group) => group.failed_tests)),
    avg_duration: mean(total(ran.map((group) => group.duration)), runs),
    coverage: newestCoverage(groups),
  };
}

/** Every workspace whose suites ran, from the grouped results. */
export function workspaceFigures(groups: readonly WorkspaceGroup[]): WorkspaceFigures[] {
  const byName = new Map<string, WorkspaceGroup[]>();
  for (const group of groups) byName.set(group._id.name, [...(byName.get(group._id.name) ?? []), group]);
  return [...byName.entries()].map(([name, own]) => figuresOf(name, own)).filter((row) => row.runs > 0);
}
