/**
 * Analytics > Staff Targets against a real database: targets set, reported,
 * met, missed and reviewed by period, the console's own counts for this month,
 * and how departments did.
 */
import { Types } from 'mongoose';
import { format, parseISO, subMonths } from 'date-fns';
import { EmployeeTargetModel } from '@modules/targets/employeeTarget/employeeTarget.model';
import { dueMonths } from '@modules/targets/employeeTarget/employeeTarget.service';
import { EmployeeTargetSettingsModel } from '@modules/targets/employeeTarget/employeeTarget.settings';
import { HrEmployeeModel } from '@modules/hr/employee/employee.model';
import { staffTargetsAnalytics } from '../../entity/staffTargets.analytics';
import { monthsDueIn } from '../../entity/staffTargets.data';
import { dayKeyIn, resolvePeriod, resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);
const THIS_MONTH = dayKeyIn(NOW, window.zone).slice(0, 7);
const LAST_MONTH = format(subMonths(parseISO(`${THIS_MONTH}-01`), 1), 'yyyy-MM');

const [ASHA, RAVI, MEERA, GONE] = Array.from({ length: 4 }, () => new Types.ObjectId());

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((item) => item.key === key);
const breakdownOf = (page: EntityAnalyticsSections, key: string) => page.breakdowns.find((item) => item.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((breakdownOf(page, key)?.slices ?? []).map((slice) => [slice.key, slice.value]));
const seriesOf = (page: EntityAnalyticsSections, trendKey: string, seriesKey: string) =>
  page.trends.find((item) => item.key === trendKey)?.series.find((item) => item.key === seriesKey)?.values ?? [];
const sum = (values: number[]) => values.reduce((all, value) => all + value, 0);

/** Reminders with no grace days: a month's last day to report is its own last day. */
const noGrace = () =>
  EmployeeTargetSettingsModel.create({
    singleton_key: 'employee-targets',
    reminders_enabled: false,
    reminder_days_before_end: 3,
    reminder_grace_days: 0,
  });

interface Seed {
  who: Types.ObjectId;
  month: string;
  created: Date;
  status?: 'ASSIGNED' | 'SUBMITTED' | 'REVIEWED';
  percent?: number;
  submitted?: Date;
  reviewed?: Date;
  units?: Array<string | null>;
  live?: boolean;
}

const person = (id: Types.ObjectId) => ({ user_id: id, name: 'Somebody', email: null });

const seedTargets = (rows: Seed[]) =>
  EmployeeTargetModel.collection.insertMany(
    rows.map((row) => ({
      employee: person(row.who),
      assigned_by: person(GONE),
      month: row.month,
      status: row.status ?? 'ASSIGNED',
      goals: (row.units ?? ['pods']).map((unit) => ({ title: 'A goal', ...(unit === null ? {} : { unit }) })),
      submission: row.submitted ? { completion_percent: row.percent ?? 0, submitted_at: row.submitted } : null,
      review: row.reviewed ? { comment: '', reviewed_by: person(GONE), reviewed_at: row.reviewed } : null,
      live: row.live ?? true,
      created_at: row.created,
    }))
  );

const seedPeople = () =>
  HrEmployeeModel.collection.insertMany(
    [
      { user: ASHA, status: 'ACTIVE', department: 'Tech' },
      { user: RAVI, status: 'ACTIVE', department: 'Sales' },
      { user: MEERA, status: 'ACTIVE', department: null },
      { user: GONE, status: 'EXITED', department: 'Tech' },
    ].map((row) => ({
      user_id: row.user,
      employee_code: String(row.user),
      status: row.status,
      job: { job_title: 'X', department: row.department },
    }))
  );

/** Reports sent in the period for months long over, so only the dates they were sent on matter. */
async function seedReports() {
  await noGrace();
  await seedPeople();
  await seedTargets([
    {
      who: ASHA,
      month: '2020-01',
      created: ago(20),
      status: 'REVIEWED',
      percent: 100,
      submitted: ago(10),
      reviewed: ago(8),
      units: ['pods', 'pods', ''],
    },
    { who: ASHA, month: '2020-02', created: ago(19), status: 'SUBMITTED', percent: 80, submitted: ago(9), units: ['calls'] },
    { who: RAVI, month: '2020-01', created: ago(18), status: 'SUBMITTED', percent: 0, submitted: ago(2), units: [null] },
    { who: MEERA, month: '2020-01', created: ago(45), status: 'SUBMITTED', percent: 49, submitted: ago(1) },
    { who: GONE, month: '2020-01', created: ago(44), status: 'SUBMITTED', percent: 50, submitted: ago(1) },
    // The previous period: set, reported and reviewed in it.
    {
      who: RAVI,
      month: '2020-02',
      created: ago(50),
      status: 'REVIEWED',
      percent: 100,
      submitted: ago(42),
      reviewed: ago(38),
    },
    { who: RAVI, month: '2020-03', created: ago(200), status: 'REVIEWED', percent: 10, submitted: ago(190), reviewed: ago(180) },
    // Deleted on the console: nowhere on the page.
    {
      who: ASHA,
      month: '2020-04',
      created: ago(3),
      status: 'REVIEWED',
      percent: 100,
      submitted: ago(2),
      reviewed: ago(1),
      live: false,
    },
  ]);
}

describe('staffTargetsAnalytics', () => {
  it('counts targets, reports and reviews by the day each happened', async () => {
    await seedReports();
    const page = await staffTargetsAnalytics(window);

    expect(kpi(page, 'tgt_set')).toMatchObject({ value: 3, previous: 3 });
    expect(kpi(page, 'tgt_reported')).toMatchObject({ value: 5, previous: 1 });
    expect(kpi(page, 'tgt_met')).toMatchObject({ value: 1, previous: 1 });
    expect(kpi(page, 'tgt_met_rate')).toMatchObject({ value: 20, previous: 100, format: 'PERCENT' });
    // 100, 80, 0, 49 and 50.
    expect(kpi(page, 'tgt_avg_completion')).toMatchObject({ value: 55.8, previous: 100, format: 'PERCENT' });
    expect(kpi(page, 'tgt_reviewed')).toMatchObject({ value: 1, previous: 1 });
    expect(kpi(page, 'tgt_review_days')).toMatchObject({ value: 2, previous: 4, format: 'DAYS', higher_is_better: false });
  });

  it('takes this month’s numbers from the Targets dashboard itself', async () => {
    await EmployeeTargetSettingsModel.create({
      singleton_key: 'employee-targets',
      reminders_enabled: true,
      reminder_days_before_end: 15,
      reminder_grace_days: 15,
    });
    await seedTargets([
      { who: ASHA, month: THIS_MONTH, created: ago(1) },
      { who: ASHA, month: LAST_MONTH, created: ago(40) },
      { who: RAVI, month: THIS_MONTH, created: ago(1), status: 'SUBMITTED', percent: 60, submitted: ago(0) },
      { who: MEERA, month: THIS_MONTH, created: ago(1), status: 'REVIEWED', percent: 90, submitted: ago(0), reviewed: NOW },
      { who: GONE, month: THIS_MONTH, created: ago(1), live: false },
      { who: RAVI, month: '2020-01', created: ago(400), status: 'SUBMITTED', percent: 60, submitted: ago(390) },
    ]);
    const page = await staffTargetsAnalytics(window);

    expect(kpi(page, 'tgt_month_total')).toMatchObject({ value: 3, previous: null });
    expect(kpi(page, 'tgt_waiting_review')).toMatchObject({ value: 2, previous: null, higher_is_better: false });
    // One unreported target in each of the two months a reminder can run for.
    expect(kpi(page, 'tgt_reminders_due')).toMatchObject({ value: (await dueMonths()).size, previous: null });
    expect(slices(page, 'tgt_by_status')).toEqual({ ASSIGNED: 1, SUBMITTED: 1, REVIEWED: 1 });
    expect(breakdownOf(page, 'tgt_by_status')?.scope).toBe('ALL_TIME');
    expect(breakdownOf(page, 'tgt_by_month')).toMatchObject({
      format: 'PERCENT',
      slices: [{ key: THIS_MONTH, label: null, value: 75 }],
    });
  });

  it('counts a target missed once its last day to report has passed in the period', async () => {
    await noGrace();
    await seedPeople();
    // Last day to report: 31 March in this period, 28 February in the one before.
    const period = resolvePeriod({ from: '2026-03-01', to: '2026-03-31' }, new Date('2026-06-01T00:00:00Z'));
    await seedTargets([
      { who: ASHA, month: '2026-03', created: new Date('2025-01-01T00:00:00Z') },
      { who: RAVI, month: '2026-03', created: new Date('2025-01-01T00:00:00Z') },
      {
        who: MEERA,
        month: '2026-03',
        created: new Date('2025-01-01T00:00:00Z'),
        status: 'SUBMITTED',
        percent: 70,
        submitted: new Date('2026-04-20T00:00:00Z'),
      },
      { who: GONE, month: '2026-03', created: new Date('2025-01-01T00:00:00Z'), live: false },
      { who: ASHA, month: '2026-02', created: new Date('2025-01-01T00:00:00Z') },
      { who: ASHA, month: '2026-04', created: new Date('2025-01-01T00:00:00Z') },
    ]);
    const page = await staffTargetsAnalytics(period);

    expect(kpi(page, 'tgt_missed')).toMatchObject({ value: 2, previous: 1, higher_is_better: false });
    expect(kpi(page, 'tgt_report_rate')).toMatchObject({ value: 33.3, previous: 0, format: 'PERCENT' });
    const missed = seriesOf(page, 'tgt_results', 'tgt_missed');
    expect(missed[period.buckets.indexOf('2026-03-31')]).toBe(2);
    expect(sum(missed)).toBe(2);
    // Nobody reported in the period, so the departments only have what they missed.
    expect(page.leaderboard?.rows).toMatchObject([
      { id: 'Sales', values: [0, 0, 0, 0, 1] },
      { id: 'Tech', values: [0, 0, 0, 0, 1] },
    ]);
  });

  it('draws a due month with no targets as nothing missed', async () => {
    await noGrace();
    const period = resolvePeriod({ from: '2026-03-01', to: '2026-03-31' }, new Date('2026-06-01T00:00:00Z'));
    const page = await staffTargetsAnalytics(period);
    expect(sum(seriesOf(page, 'tgt_results', 'tgt_missed'))).toBe(0);
    expect(kpi(page, 'tgt_report_rate')).toMatchObject({ value: 0, previous: 0 });
  });

  it('follows the grace days into the month after, and knows no month before the module’s first', () => {
    const grace = { enabled: true, daysBeforeEnd: 3, graceDays: 5 };
    const april = [new Date('2026-03-31T18:30:00Z'), new Date('2026-04-30T18:30:00Z')] as const;
    expect(monthsDueIn(...april, 'Asia/Kolkata', grace)).toEqual([{ month: '2026-03', day: '2026-04-05' }]);
    expect(monthsDueIn(...april, 'Asia/Kolkata', { ...grace, graceDays: 0 })).toEqual([{ month: '2026-04', day: '2026-04-30' }]);
    expect(monthsDueIn(new Date('1990-01-01T00:00:00Z'), new Date('1990-06-01T00:00:00Z'), 'UTC', grace)).toEqual([]);
  });

  it('splits reports by completion and goals by what they are measured in', async () => {
    await seedReports();
    const page = await staffTargetsAnalytics(window);

    expect(slices(page, 'tgt_by_completion')).toEqual({ p0: 1, p1: 1, p50: 1, p80: 1, p100: 1 });
    expect(breakdownOf(page, 'tgt_goals_by_unit')?.slices).toEqual([
      { key: 'none', label: null, value: 2 },
      { key: 'pods', label: 'pods', value: 2 },
      { key: 'calls', label: 'calls', value: 1 },
    ]);
  });

  it('draws the period’s totals over its buckets', async () => {
    await seedReports();
    const page = await staffTargetsAnalytics(window);

    expect(sum(seriesOf(page, 'tgt_activity', 'tgt_set'))).toBe(3);
    expect(sum(seriesOf(page, 'tgt_activity', 'tgt_reported'))).toBe(5);
    expect(sum(seriesOf(page, 'tgt_activity', 'tgt_reviewed'))).toBe(1);
    expect(sum(seriesOf(page, 'tgt_results', 'tgt_met'))).toBe(1);
    expect(sum(seriesOf(page, 'tgt_results', 'tgt_below'))).toBe(4);
    const completion = seriesOf(page, 'tgt_completion', 'tgt_avg_completion');
    expect(completion[window.buckets.indexOf(dayKeyIn(ago(10), window.zone))]).toBe(100);
    // Two reports that day: 49 and 50.
    expect(completion[window.buckets.indexOf(dayKeyIn(ago(1), window.zone))]).toBe(49.5);
  });

  it('adds reports up by department, leaving out people with none and people who left', async () => {
    await seedReports();
    const page = await staffTargetsAnalytics(window);

    expect(page.leaderboard?.rows).toMatchObject([
      { id: 'Tech', name: 'Tech', caption: null, values: [2, 1, 50, 90, 0] },
      { id: 'Sales', name: 'Sales', caption: null, values: [1, 0, 0, 0, 0] },
    ]);
  });

  it('links every widget to the Targets console', async () => {
    await seedReports();
    const page = await staffTargetsAnalytics(window);

    expect(page.link).toEqual({ surface: 'targets', path: '/' });
    expect(kpi(page, 'tgt_month_total')?.link).toEqual({ surface: 'targets', path: '/' });
    expect(kpi(page, 'tgt_set')?.link).toEqual({ surface: 'targets', path: '/employee-targets' });
    expect(page.leaderboard?.link).toEqual({ surface: 'targets', path: '/employee-targets' });
    expect([...page.kpis, ...page.trends, ...page.breakdowns].filter((widget) => !widget.link)).toEqual([]);
  });

  it('reads zero everywhere on an empty database', async () => {
    const page = await staffTargetsAnalytics(window);

    expect(page.kpis).toHaveLength(12);
    expect(page.kpis.filter((item) => item.value !== 0)).toEqual([]);
    expect(page.breakdowns.flatMap((item) => item.slices).filter((slice) => slice.value !== 0)).toEqual([]);
    expect(page.trends.flatMap((item) => item.series.flatMap((line) => line.values)).filter((value) => value !== 0)).toEqual([]);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
