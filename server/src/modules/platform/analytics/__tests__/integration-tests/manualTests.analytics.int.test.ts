/**
 * Analytics > Testing > Manual Tests against a real database: the board as it
 * stands, what was added and run, the regression reports of both periods, and
 * the testers' work.
 */
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { ManualTestCaseModel, ManualTestColumnModel } from '@modules/platform/manualTest/manualTest.model';
import { manualTestService } from '@modules/platform/manualTest/manualTest.service';
import { RegressionReportModel } from '@modules/platform/regressionReport/regressionReport.model';
import { manualTestsAnalytics } from '../../entity/manualTests.analytics';
import { dayKeyIn, resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);
/** A due date is a plain day, stored at UTC midnight. */
const dueIn = (days: number) =>
  new Date(`${dayKeyIn(new Date(NOW.getTime() + days * DAY), window.zone)}T00:00:00.000Z`);

const id = () => new Types.ObjectId();
const [TODO, REVIEW, PASSED, FAILED, BLOCKED, DROPPED] = [id(), id(), id(), id(), id(), id()];
const [RIYA, SAM, REMOVED] = [id(), id(), id()];

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((k) => k.key === key);
const breakdownOf = (page: EntityAnalyticsSections, key: string) => page.breakdowns.find((b) => b.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((breakdownOf(page, key)?.slices ?? []).map((s) => [s.key, s.value]));
const series = (page: EntityAnalyticsSections, trend: string, key: string) =>
  page.trends.find((t) => t.key === trend)?.series.find((s) => s.key === key)?.values ?? [];
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

let nextNo = 0;
const testCase = (column_id: Types.ObjectId, more: Record<string, unknown> = {}) => {
  nextNo += 1;
  return {
    number: nextNo, key: `QA-${nextNo}`, title: 'Secret title', type: 'TEST_CASE', priority: 'MEDIUM', rank: `a${nextNo}`,
    column_id, assignee_id: null, surface: '', due_date: null, executed_at: null, created_at: ago(200), updated_at: NOW, ...more,
  };
};
const report = (kind: string, status: string, created_at: Date, counts: Record<string, number>, state = 'READY') => ({
  kind, status, state, created_at, run_id: id(), run_no: 'r', branch: 'staging',
  counts: { regressed: 0, fixed: 0, still_failing: 0, new_failing: 0, new_tests: 0, removed_tests: 0, ...counts },
});

async function seed() {
  await UserModel.collection.insertMany([
    { _id: RIYA, profile: { first_name: 'Riya', last_name: 'Sen' } },
    { _id: SAM, profile: { first_name: 'Sam' } },
  ] as never[]);
  await ManualTestColumnModel.collection.insertMany([
    // Columns are told apart by what they mean, whatever they are called.
    { _id: TODO, name: 'Backlog', order: 0, category: 'TODO' },
    { _id: REVIEW, name: 'Look again', order: 1, category: 'IN_REVIEW' },
    { _id: PASSED, name: 'Verified', order: 2, category: 'PASSED' },
    { _id: FAILED, name: 'Broken', order: 3, category: 'FAILED' },
    { _id: BLOCKED, name: 'Stuck', order: 4, category: 'BLOCKED' },
  ] as never[]);
  await ManualTestCaseModel.collection.insertMany([
    testCase(TODO, { assignee_id: RIYA, surface: 'crm', priority: 'HIGH', due_date: dueIn(-2), created_at: ago(1) }),
    testCase(PASSED, { assignee_id: RIYA, surface: 'crm', executed_at: ago(2), due_date: dueIn(-3) }),
    testCase(PASSED, { assignee_id: RIYA, surface: 'mweb', executed_at: ago(35), created_at: ago(36) }),
    testCase(FAILED, { assignee_id: RIYA, type: 'BUG', executed_at: ago(2), due_date: dueIn(-3), created_at: ago(5) }),
    testCase(BLOCKED, { assignee_id: SAM, type: 'BUG', surface: 'crm', due_date: dueIn(-1) }),
    testCase(PASSED, { assignee_id: SAM, type: 'BUG', executed_at: ago(4) }),
    // Due today is not late, and due later is not either.
    testCase(REVIEW, { assignee_id: REMOVED, due_date: dueIn(0), surface: 'gone-console' }),
    testCase(TODO, { due_date: dueIn(4), priority: 'LOWEST' }),
    // Run by nobody in particular, long before either period.
    testCase(PASSED, { executed_at: ago(90) }),
    // Its column has been removed: on the board's total, under no category.
    testCase(DROPPED, { type: 'BUG', surface: undefined }),
  ] as never[]);
  await RegressionReportModel.collection.insertMany([
    report('UNIT', 'CLEAN', ago(1), { fixed: 3, new_tests: 7 }),
    report('UNIT', 'REGRESSED', ago(2), { regressed: 4, new_failing: 1, still_failing: 2 }),
    report('E2E', 'REGRESSED', ago(6), { regressed: 1, removed_tests: 5, fixed: 1 }),
    // Still being built, so nobody can read it.
    report('UNIT', 'CLEAN', ago(1), { regressed: 99 }, 'BUILDING'),
    report('UNIT', 'CLEAN', ago(40), { fixed: 2 }),
    report('E2E', 'REGRESSED', ago(45), { regressed: 2, new_failing: 3 }),
    report('UNIT', 'REGRESSED', ago(70), { regressed: 50 }),
  ] as never[]);
}

describe('manualTestsAnalytics', () => {
  it('reads the board as it stands, the way the Tests console counts it', async () => {
    await seed();
    const page = await manualTestsAnalytics(window);

    expect(kpi(page, 'man_cases')).toMatchObject({ value: 10, previous: null });
    // Four passed and one failed.
    expect(kpi(page, 'man_pass_rate')).toMatchObject({ value: 80, previous: null, format: 'PERCENT' });
    expect(kpi(page, 'man_open_bugs')).toMatchObject({ value: 2, previous: null, higher_is_better: false });
    expect(kpi(page, 'man_overdue')).toMatchObject({ value: 2, previous: null, higher_is_better: false });

    const board = await manualTestService.boardStats(NOW);
    expect(kpi(page, 'man_cases')?.value).toBe(board.total);
    expect(kpi(page, 'man_open_bugs')?.value).toBe(board.open_bugs);
    expect(kpi(page, 'man_pass_rate')?.value).toBe((board.pass_rate ?? 0) * 100);
    expect(slices(page, 'man_by_category')).toEqual(
      Object.fromEntries(board.by_category.map((row) => [row.key, row.count]))
    );
  });

  it('counts what was added, run and reported', async () => {
    await seed();
    const page = await manualTestsAnalytics(window);

    expect(kpi(page, 'man_created')).toMatchObject({ value: 2, previous: 1 });
    // Only the last run of a case is kept, so an earlier period is never complete.
    expect(kpi(page, 'man_executed')).toMatchObject({ value: 3, previous: null });
    expect(kpi(page, 'man_reports')).toMatchObject({ value: 3, previous: 2 });
    expect(kpi(page, 'man_clean_rate')).toMatchObject({ value: 33.3, previous: 50, format: 'PERCENT' });
    expect(kpi(page, 'man_regressed')).toMatchObject({ value: 5, previous: 2, higher_is_better: false });
    expect(kpi(page, 'man_new_failing')).toMatchObject({ value: 1, previous: 3, higher_is_better: false });
    expect(kpi(page, 'man_fixed')).toMatchObject({ value: 4, previous: 2 });
  });

  it('splits the cases and what the reports found', async () => {
    await seed();
    const page = await manualTestsAnalytics(window);

    expect(slices(page, 'man_by_category')).toEqual({
      TODO: 2, IN_PROGRESS: 0, IN_REVIEW: 1, PASSED: 4, FAILED: 1, BLOCKED: 1,
    });
    expect(slices(page, 'man_by_priority')).toEqual({ LOWEST: 1, LOW: 0, MEDIUM: 8, HIGH: 1, HIGHEST: 0 });
    expect(slices(page, 'man_by_type')).toEqual({ TEST_CASE: 6, BUG: 4, REGRESSION: 0, EXPLORATORY: 0, TASK: 0 });
    expect(breakdownOf(page, 'man_by_surface')?.slices).toEqual([
      { key: 'none', label: null, value: 5 },
      { key: 'crm', label: 'CRM', value: 3 },
      { key: 'gone-console', label: 'gone-console', value: 1 },
      { key: 'mweb', label: 'mWeb (Member App)', value: 1 },
    ]);
    expect(slices(page, 'man_report_kind')).toEqual({ UNIT: 2, E2E: 1 });
    expect(slices(page, 'man_buckets')).toEqual({
      REGRESSED: 5, FIXED: 4, STILL_FAILING: 2, NEW_FAILING: 1, NEW_TESTS: 7, REMOVED_TESTS: 5,
    });
  });

  it('draws each day of the period', async () => {
    await seed();
    const page = await manualTestsAnalytics(window);
    const at = (days: number) => window.buckets.indexOf(dayKeyIn(ago(days), window.zone));

    expect(series(page, 'man_activity', 'man_executed')[at(2)]).toBe(2);
    expect(sum(series(page, 'man_activity', 'man_created'))).toBe(2);
    expect(sum(series(page, 'man_report_results', 'man_reports_clean'))).toBe(1);
    expect(sum(series(page, 'man_report_results', 'man_reports_regressed'))).toBe(2);
    expect(series(page, 'man_test_changes', 'man_regressed')[at(2)]).toBe(4);
    expect(sum(series(page, 'man_test_changes', 'man_fixed'))).toBe(4);
  });

  it('ranks testers by their cases, with how those stand and what they ran', async () => {
    await seed();
    const rows = (await manualTestsAnalytics(window)).leaderboard?.rows ?? [];

    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      name: 'Riya Sen',
      values: [4, 2, 1, 0, 2],
      link: { surface: 'tests', path: `/manual/board?assignee=${RIYA.toHexString()}` },
    });
    expect(rows[1]).toMatchObject({ name: 'Sam', values: [2, 1, 0, 1, 1] });
    // An account that is gone is listed by its id.
    expect(rows[2]).toMatchObject({ name: REMOVED.toHexString(), values: [1, 0, 0, 0, 0] });
  });

  it('breaks a tie between testers by id', async () => {
    const [a, b] = [id(), id()].sort((x, y) => x.toHexString().localeCompare(y.toHexString()));
    await ManualTestCaseModel.collection.insertMany([
      testCase(TODO, { assignee_id: b }),
      testCase(TODO, { assignee_id: a }),
    ] as never[]);
    const rows = (await manualTestsAnalytics(window)).leaderboard?.rows ?? [];
    expect(rows.map((row) => row.id)).toEqual([a.toHexString(), b.toHexString()]);
  });

  it('links every widget to the Tests console and shows no case text', async () => {
    await seed();
    const page = await manualTestsAnalytics(window);
    expect(page.link).toEqual({ surface: 'tests', path: '/manual/board' });
    expect(kpi(page, 'man_open_bugs')?.link).toEqual({ surface: 'tests', path: '/manual/board?type=BUG' });
    expect(kpi(page, 'man_reports')?.link).toEqual({ surface: 'tests', path: '/regression/reports' });
    const widgets = [...page.kpis, ...page.trends, ...page.breakdowns, page.leaderboard];
    expect(widgets.every((widget) => widget?.link)).toBe(true);
    expect(JSON.stringify(page)).not.toContain('Secret title');
  });

  it('reads an empty database as zeros', async () => {
    const page = await manualTestsAnalytics(window);
    expect(page.kpis).toHaveLength(11);
    expect(page.kpis.every((k) => k.value === 0)).toBe(true);
    expect(page.trends.every((t) => t.series.every((s) => sum(s.values) === 0))).toBe(true);
    expect(slices(page, 'man_by_surface')).toEqual({});
    expect(slices(page, 'man_report_kind')).toEqual({ UNIT: 0, E2E: 0 });
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
