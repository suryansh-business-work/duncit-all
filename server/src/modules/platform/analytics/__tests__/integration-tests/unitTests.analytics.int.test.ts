/**
 * Analytics > Testing > Unit Tests against a real database: the runs CI
 * reported, what their tests did, the newest coverage, and the workspaces that
 * break most.
 */
import { Types } from 'mongoose';
import { UnitTestRunModel } from '@modules/platform/unitTestRun/unitTestRun.model';
import { unitTestsAnalytics } from '../../entity/unitTests.analytics';
import { dayKeyIn, resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const MIN = 60_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((k) => k.key === key);
const breakdownOf = (page: EntityAnalyticsSections, key: string) => page.breakdowns.find((b) => b.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((breakdownOf(page, key)?.slices ?? []).map((s) => [s.key, s.value]));
const series = (page: EntityAnalyticsSections, trend: string, key: string) =>
  page.trends.find((t) => t.key === trend)?.series.find((s) => s.key === key)?.values ?? [];
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

const workspace = (name: string, status: string, failed = 0, duration_ms = 0, lines: [number, number] | null = null) => ({
  name, status, failed, duration_ms, dir: name, group: 'g', runner: 'VITEST',
  coverage: lines ? { lines: { covered: lines[0], total: lines[1] } } : null,
});
type Workspace = ReturnType<typeof workspace>;

let nextNo = 0;
interface RunSeed {
  status: string;
  at: Date;
  counts?: [number, number, number, number];
  suitesFailed?: number;
  ms?: number | null;
  lines?: number | null;
  branch?: string;
  trigger?: string;
  workflow?: string;
  workspaces?: Workspace[];
}
const run = ({ status, at, counts = [0, 0, 0, 0], suitesFailed = 0, ms = null, lines = null, branch = 'staging', trigger = 'PUSH', workflow = 'SONAR', workspaces = [] }: RunSeed) => {
  nextNo += 1;
  const [tests, passed, failed, skipped] = counts;
  return {
    _id: new Types.ObjectId(),
    run_no: `DUN-UT-${nextNo}`, status, trigger, workflow, branch, github_run_id: `gh-${nextNo}`, triggered_by: 'secret@duncit.test',
    totals: { suites: 1, suites_failed: suitesFailed, tests, passed, failed, skipped, todo: 0, duration_ms: 1 },
    duration_ms: ms, lines_pct: lines, finished_at: ms === null ? null : new Date(at.getTime() + ms),
    workspaces, created_at: at,
  };
};

async function seed() {
  await UnitTestRunModel.collection.insertMany([
    run({
      status: 'PASSED', at: ago(1), counts: [100, 98, 0, 2], ms: 10 * MIN, lines: 84.25,
      workspaces: [
        workspace('server', 'PASSED', 0, 6 * MIN, [80, 100]),
        workspace('@duncit/ui', 'REUSED', 0, 5 * MIN, [30, 40]),
        workspace('docs', 'NO_TESTS'),
      ],
    }),
    run({
      status: 'FAILED', at: ago(3), counts: [100, 90, 8, 2], suitesFailed: 3, ms: 20 * MIN, lines: 80,
      workspaces: [
        workspace('server', 'FAILED', 8, 2 * MIN, [70, 100]),
        workspace('@duncit/ui', 'PASSED', 0, 4 * MIN, [20, 40]),
        workspace('portals/crm', 'ERROR'),
      ],
    }),
    // Cancelled by the sweep: it ran for an hour and finished nothing.
    run({ status: 'CANCELLED', at: ago(4), ms: 60 * MIN, branch: 'main', trigger: 'SCHEDULE', workflow: 'COVERAGE' }),
    run({ status: 'RUNNING', at: ago(0), trigger: 'PORTAL', branch: '' }),
    // Finished before durations and coverage were stored.
    run({
      status: 'PASSED', at: ago(6), counts: [50, 50, 0, 0],
      workspaces: [workspace('portals/crm', 'PASSED', 0, 3 * MIN, [0, 0]), workspace('server', 'PASSED', 0, MIN)],
    }),
    run({ status: 'FAILED', at: ago(40), counts: [40, 30, 10, 0], suitesFailed: 2, ms: 30 * MIN, lines: 60 }),
    run({ status: 'PASSED', at: ago(50), counts: [10, 10, 0, 0], ms: 10 * MIN, lines: 55 }),
    run({ status: 'PASSED', at: ago(70), counts: [10, 10, 0, 0], ms: MIN, lines: 10, workspaces: [workspace('old', 'FAILED', 9)] }),
  ] as never[]);
}

describe('unitTestsAnalytics', () => {
  it('counts the runs and their tests, with the previous period beside them', async () => {
    await seed();
    const page = await unitTestsAnalytics(window);

    expect(kpi(page, 'utr_runs')).toMatchObject({ value: 5, previous: 2 });
    // Two of the three that passed or failed; a running or cancelled run is neither.
    expect(kpi(page, 'utr_run_pass_rate')).toMatchObject({ value: 66.7, previous: 50, format: 'PERCENT' });
    expect(kpi(page, 'utr_cancelled')).toMatchObject({ value: 1, previous: 0, higher_is_better: false });
    expect(kpi(page, 'utr_tests')).toMatchObject({ value: 250, previous: 50 });
    // 238 of the 246 that passed or failed.
    expect(kpi(page, 'utr_test_pass_rate')).toMatchObject({ value: 96.7, previous: 80 });
    expect(kpi(page, 'utr_failed_tests')).toMatchObject({ value: 8, previous: 10, higher_is_better: false });
    expect(kpi(page, 'utr_skipped_tests')).toMatchObject({ value: 4, previous: 0 });
    expect(kpi(page, 'utr_suites_failed')).toMatchObject({ value: 3, previous: 2 });
    // The cancelled hour and the run with no duration are left out.
    expect(kpi(page, 'utr_avg_duration')).toMatchObject({ value: 15 * MIN, previous: 20 * MIN, format: 'DURATION' });
  });

  it('reads coverage from the newest measured run of each period', async () => {
    await seed();
    const page = await unitTestsAnalytics(window);
    expect(kpi(page, 'utr_line_coverage')).toMatchObject({ value: 84.25, previous: 60, format: 'PERCENT' });
  });

  it('shows coverage with nothing to compare when no earlier run measured any', async () => {
    await UnitTestRunModel.collection.insertMany([run({ status: 'PASSED', at: ago(1), ms: MIN, lines: 70 })] as never[]);
    const page = await unitTestsAnalytics(window);
    expect(kpi(page, 'utr_line_coverage')).toMatchObject({ value: 70, previous: null });
  });

  it('splits the runs by outcome, trigger, workflow and branch', async () => {
    await seed();
    const page = await unitTestsAnalytics(window);

    expect(slices(page, 'utr_status')).toEqual({ QUEUED: 0, RUNNING: 1, PASSED: 2, FAILED: 1, CANCELLED: 1 });
    expect(slices(page, 'utr_trigger')).toEqual({ PUSH: 3, SCHEDULE: 1, PORTAL: 1, MANUAL: 0 });
    expect(slices(page, 'utr_workflow')).toEqual({ SONAR: 4, COVERAGE: 1 });
    expect(breakdownOf(page, 'utr_branch')?.slices).toEqual([
      { key: 'staging', label: 'staging', value: 3 },
      { key: 'main', label: 'main', value: 1 },
      { key: 'none', label: null, value: 1 },
    ]);
  });

  it('splits workspace results by outcome and failed tests by workspace', async () => {
    await seed();
    const page = await unitTestsAnalytics(window);

    expect(slices(page, 'utr_workspace_status')).toEqual({ PASSED: 4, FAILED: 1, ERROR: 1, REUSED: 1, NO_TESTS: 1 });
    expect(breakdownOf(page, 'utr_failures')?.slices).toEqual([{ key: 'server', label: 'server', value: 8 }]);
  });

  it('ranks workspaces by how often they broke, with a reused result counted as no run', async () => {
    await seed();
    const rows = (await unitTestsAnalytics(window)).leaderboard?.rows ?? [];

    expect(rows.map((row) => row.name)).toEqual(['server', 'portals/crm', '@duncit/ui']);
    // Three runs of 6, 2 and 1 minutes; its newest coverage is 80 of 100 lines.
    expect(rows[0].values).toEqual([3, 66.7, 8, 3 * MIN, 80]);
    // An ERROR is a broken run; nothing was measured.
    expect(rows[1].values).toEqual([2, 50, 0, 1.5 * MIN, null]);
    // One real run, and the coverage the newer reused result still carries.
    expect(rows[2].values).toEqual([1, 100, 0, 4 * MIN, 75]);
  });

  it('lists workspaces that broke equally often by name', async () => {
    await UnitTestRunModel.collection.insertMany([
      run({ status: 'FAILED', at: ago(1), workspaces: [workspace('zeta', 'FAILED', 1), workspace('alpha', 'FAILED', 1)] }),
    ] as never[]);
    const rows = (await unitTestsAnalytics(window)).leaderboard?.rows ?? [];
    expect(rows.map((row) => row.name)).toEqual(['alpha', 'zeta']);
  });

  it('draws runs, tests and durations per day', async () => {
    await seed();
    const page = await unitTestsAnalytics(window);
    const at = (days: number) => window.buckets.indexOf(dayKeyIn(ago(days), window.zone));

    expect(sum(series(page, 'utr_runs', 'utr_runs_passed'))).toBe(2);
    expect(series(page, 'utr_runs', 'utr_runs_failed')[at(3)]).toBe(1);
    expect(series(page, 'utr_runs', 'utr_cancelled')[at(4)]).toBe(1);
    expect(sum(series(page, 'utr_results', 'utr_tests_passed'))).toBe(238);
    expect(sum(series(page, 'utr_results', 'utr_skipped_tests'))).toBe(4);
    expect(series(page, 'utr_duration', 'utr_avg_duration')[at(3)]).toBe(20 * MIN);
    expect(series(page, 'utr_duration', 'utr_avg_duration')[at(6)]).toBe(0);
  });

  it('links every widget to the Tests console and names nobody', async () => {
    await seed();
    const page = await unitTestsAnalytics(window);
    expect(page.link).toEqual({ surface: 'tests', path: '/unit/runs' });
    const widgets = [...page.kpis, ...page.trends, ...page.breakdowns, page.leaderboard];
    expect(widgets.every((widget) => widget?.link)).toBe(true);
    expect(JSON.stringify(page)).not.toContain('secret@duncit.test');
  });

  it('reads an empty database as zeros, with no coverage to show', async () => {
    const page = await unitTestsAnalytics(window);
    expect(page.kpis).toHaveLength(9);
    expect(kpi(page, 'utr_line_coverage')).toBeUndefined();
    expect(page.kpis.every((k) => k.value === 0)).toBe(true);
    expect(page.trends.every((t) => t.series.every((s) => sum(s.values) === 0))).toBe(true);
    expect(slices(page, 'utr_branch')).toEqual({});
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
