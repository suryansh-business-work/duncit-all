import {
  UNIT_RUN_STATUSES,
  UNIT_RUN_TRIGGERS,
  UNIT_WORKFLOWS,
  UNIT_WORKSPACE_STATUSES,
} from '@modules/platform/unitTestRun/unitTestRun.model';
import { splitPeriod, sumBy } from './aggregates';
import { consoleLink } from './links';
import type { AnalyticsWindow } from './window';
import {
  breakdown,
  countMap,
  fixedSlices,
  kpi,
  linkEverything,
  mean,
  pct,
  rankedSlices,
  topSlices,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import {
  lineCoverageAt,
  loadUnitMix,
  loadUnitRuns,
  loadWorkspaceGroups,
  workspaceFigures,
  type UnitRunDay,
  type WorkspaceFigures,
  type WorkspaceGroup,
} from './unitTests.data';

/**
 * Analytics > Testing > Unit Tests: the unit suite runs CI reports. How often
 * they go green, how many tests they run and how many fail, how long they take
 * and which workspaces break most. SonarQube's own coverage is another page.
 */

const PAGE = consoleLink('tests', '/unit/runs');
const PERCENT = { format: 'PERCENT' } as const;
const LOWER = { higherIsBetter: false } as const;

type Field = Exclude<keyof UnitRunDay, '_id'>;

function unitTotals(days: readonly UnitRunDay[], window: AnalyticsWindow) {
  const of = (field: Field) => splitPeriod(days, window, (row) => row[field]);
  return {
    runs: of('runs'),
    passed: of('passed'),
    failed: of('failed'),
    cancelled: of('cancelled'),
    tests: of('tests'),
    testsPassed: of('tests_passed'),
    testsFailed: of('tests_failed'),
    testsSkipped: of('tests_skipped'),
    suitesFailed: of('suites_failed'),
    timed: of('timed'),
    duration: of('duration'),
  };
}

type UnitTotals = ReturnType<typeof unitTotals>;

/** The rates of one period: a run still going, or cancelled, neither passed nor failed. */
function rates(t: UnitTotals, period: 'now' | 'before') {
  return {
    runs: pct(t.passed[period], t.passed[period] + t.failed[period]),
    tests: pct(t.testsPassed[period], t.testsPassed[period] + t.testsFailed[period]),
    duration: mean(t.duration[period], t.timed[period]),
  };
}

/** The coverage of the newest measured run. Before there is one there is nothing to show. */
function coverageKpis(coverage: number | null, before: number | null): AnalyticsKpi[] {
  return coverage === null ? [] : [kpi('utr_line_coverage', coverage, before, PERCENT)];
}

function unitKpis(t: UnitTotals, coverage: number | null, coverageBefore: number | null): AnalyticsKpi[] {
  const now = rates(t, 'now');
  const before = rates(t, 'before');
  return [
    kpi('utr_runs', t.runs.now, t.runs.before),
    kpi('utr_run_pass_rate', now.runs, before.runs, PERCENT),
    kpi('utr_cancelled', t.cancelled.now, t.cancelled.before, LOWER),
    kpi('utr_tests', t.tests.now, t.tests.before),
    kpi('utr_test_pass_rate', now.tests, before.tests, PERCENT),
    kpi('utr_failed_tests', t.testsFailed.now, t.testsFailed.before, LOWER),
    kpi('utr_skipped_tests', t.testsSkipped.now, t.testsSkipped.before, LOWER),
    kpi('utr_suites_failed', t.suitesFailed.now, t.suitesFailed.before, LOWER),
    kpi('utr_avg_duration', now.duration, before.duration, { ...LOWER, format: 'DURATION' }),
    ...coverageKpis(coverage, coverageBefore),
  ];
}

function unitTrends(t: UnitTotals, window: AnalyticsWindow): AnalyticsTrend[] {
  const durations = t.duration.series.map((ms, index) => mean(ms, t.timed.series[index]));
  return [
    trend('utr_runs', window, [
      { key: 'utr_runs_passed', values: t.passed.series },
      { key: 'utr_runs_failed', values: t.failed.series },
      { key: 'utr_cancelled', values: t.cancelled.series },
    ]),
    trend('utr_results', window, [
      { key: 'utr_tests_passed', values: t.testsPassed.series },
      { key: 'utr_failed_tests', values: t.testsFailed.series },
      { key: 'utr_skipped_tests', values: t.testsSkipped.series },
    ]),
    trend('utr_duration', window, [{ key: 'utr_avg_duration', values: durations }], 'DURATION'),
  ];
}

/** Branches named by themselves; a run that gave no branch is `none`. */
function branchCounts(rows: ReadonlyArray<{ _id: string; count: number }>) {
  const counts = new Map(rows.map((row) => [row._id || 'none', row.count]));
  const names = new Map(rows.filter((row) => row._id).map((row) => [row._id, row._id]));
  return { counts, names };
}

type UnitMix = Awaited<ReturnType<typeof loadUnitMix>>;

function unitBreakdowns(
  mix: UnitMix,
  groups: readonly WorkspaceGroup[],
  workspaces: readonly WorkspaceFigures[]
): AnalyticsBreakdown[] {
  const ordered = { ordered: true } as const;
  const byStatus = sumBy(groups, (group) => group._id.status, (group) => group.count);
  const broken = workspaces.filter((row) => row.failed_tests > 0);
  const { counts, names } = branchCounts(mix.branch);
  return [
    breakdown('utr_status', fixedSlices(UNIT_RUN_STATUSES, countMap(mix.status)), ordered),
    breakdown('utr_trigger', fixedSlices(UNIT_RUN_TRIGGERS, countMap(mix.trigger))),
    breakdown('utr_workflow', fixedSlices(UNIT_WORKFLOWS, countMap(mix.workflow))),
    breakdown('utr_branch', topSlices(counts, names)),
    breakdown('utr_workspace_status', fixedSlices(UNIT_WORKSPACE_STATUSES, byStatus), ordered),
    breakdown('utr_failures', rankedSlices(broken, (row) => row.name, (row) => row.failed_tests)),
  ];
}

/** The ten least reliable workspaces of the period. */
function workspaceLeaderboard(workspaces: readonly WorkspaceFigures[]): AnalyticsLeaderboard {
  const ranked = [...workspaces]
    .sort(
      (a, b) => b.failed_runs - a.failed_runs || b.failed_tests - a.failed_tests || a.name.localeCompare(b.name)
    )
    .slice(0, 10);
  return {
    key: 'utr_workspaces',
    columns: [
      { key: 'utr_times_run', format: 'COUNT' },
      { key: 'utr_run_pass_rate', format: 'PERCENT' },
      { key: 'utr_failed_tests', format: 'COUNT' },
      { key: 'utr_avg_duration', format: 'DURATION' },
      { key: 'utr_line_coverage', format: 'PERCENT' },
    ],
    rows: ranked.map((row) => ({
      id: row.name,
      name: row.name,
      caption: null,
      values: [row.runs, row.pass_rate, row.failed_tests, row.avg_duration, row.coverage],
    })),
  };
}

export async function unitTestsAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const [days, mix, groups, coverage, coverageBefore] = await Promise.all([
    loadUnitRuns(window),
    loadUnitMix(window.from, window.to),
    loadWorkspaceGroups(window.from, window.to),
    lineCoverageAt(window.to),
    lineCoverageAt(window.prevTo),
  ]);
  const totals = unitTotals(days, window);
  const workspaces = workspaceFigures(groups);
  return linkEverything(
    {
      kpis: unitKpis(totals, coverage, coverageBefore),
      trends: unitTrends(totals, window),
      breakdowns: unitBreakdowns(mix, groups, workspaces),
      leaderboard: workspaceLeaderboard(workspaces),
    },
    PAGE
  );
}
