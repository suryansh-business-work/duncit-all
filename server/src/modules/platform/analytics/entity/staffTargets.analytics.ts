import type { AuthUser } from '@context';
import { targetsDashboardService } from '@modules/targets/dashboard/targetsDashboard.service';
import { EMPLOYEE_TARGET_STATUSES, type ReminderWindow } from '@modules/targets/employeeTarget/employeeTarget.rules';
import { employeeTargetSettingsService } from '@modules/targets/employeeTarget/employeeTarget.settings';
import { consoleLink } from './links';
import { countOf, splitPeriod } from './aggregates';
import { seriesFromDays, type AnalyticsWindow } from './window';
import {
  bandSlices,
  breakdown,
  countMap,
  fixedSlices,
  kpi,
  linkEverything,
  mean,
  pct,
  topSlices,
  total,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type Band,
  type EntityAnalyticsSections,
} from './shapes';
import {
  departmentRows,
  dueTargets,
  goalsByUnit,
  monthsDueIn,
  reportDays,
  reportsByMonth,
  reportsByPercent,
  reviewDays,
  setDays,
  type DepartmentRow,
  type DueMonth,
  type DueRow,
  type MonthRow,
  type PercentRow,
} from './staffTargets.data';

/**
 * Analytics > Staff Targets: the monthly targets set for employees, what they
 * reported against them and how quickly that was reviewed. A target is met when
 * its report says 100%, and missed when its last day to report has passed
 * without one.
 */

const PAGE = consoleLink('targets', '/');
const TARGETS = consoleLink('targets', '/employee-targets');

const DAY_MS = 86_400_000;

/** The reported completion, in percent. */
const COMPLETION_BANDS: Band[] = [0, 1, 50, 80, 100].map((min) => ({ key: `p${min}`, min }));

/** The dashboard asks who is looking only to say whether they may edit a growth plan, which this page never shows. */
const READER: AuthUser = { id: '', roles: [] };

type Overview = Awaited<ReturnType<typeof targetsDashboardService.overview>>;

interface DueTotals {
  months: DueMonth[];
  rows: DueRow[];
  due: number;
  missed: number;
}

async function loadDue(from: Date, to: Date, zone: string, reminders: ReminderWindow): Promise<DueTotals> {
  const months = monthsDueIn(from, to, zone, reminders);
  const rows = await dueTargets(months);
  return { months, rows, due: total(rows.map((row) => row.due)), missed: total(rows.map((row) => row.missed)) };
}

async function loadTotals(window: AnalyticsWindow, reminders: ReminderWindow) {
  const [set, reports, reviews, due, prevDue] = await Promise.all([
    setDays(window),
    reportDays(window),
    reviewDays(window),
    loadDue(window.from, window.to, window.zone, reminders),
    loadDue(window.prevFrom, window.prevTo, window.zone, reminders),
  ]);
  return {
    set: splitPeriod(set, window, countOf),
    reported: splitPeriod(reports, window, (row) => row.reported),
    met: splitPeriod(reports, window, (row) => row.met),
    percent: splitPeriod(reports, window, (row) => row.percent_sum),
    reviewed: splitPeriod(reviews, window, countOf),
    waitMs: splitPeriod(reviews, window, (row) => row.wait_ms),
    due,
    prevDue,
  };
}

type Totals = Awaited<ReturnType<typeof loadTotals>>;

function targetKpis(totals: Totals, overview: Overview): AnalyticsKpi[] {
  const { set, reported, met, percent, reviewed, waitMs, due, prevDue } = totals;
  const rate = { format: 'PERCENT' } as const;
  const worse = { higherIsBetter: false };
  const reviewDaysOf = (ms: number, count: number) => mean(ms / DAY_MS, count);
  return [
    kpi('tgt_set', set.now, set.before),
    kpi('tgt_reported', reported.now, reported.before),
    kpi('tgt_met', met.now, met.before),
    kpi('tgt_met_rate', pct(met.now, reported.now), pct(met.before, reported.before), rate),
    kpi('tgt_avg_completion', mean(percent.now, reported.now), mean(percent.before, reported.before), rate),
    kpi('tgt_missed', due.missed, prevDue.missed, worse),
    kpi('tgt_report_rate', pct(due.due - due.missed, due.due), pct(prevDue.due - prevDue.missed, prevDue.due), rate),
    kpi('tgt_reviewed', reviewed.now, reviewed.before),
    kpi('tgt_review_days', reviewDaysOf(waitMs.now, reviewed.now), reviewDaysOf(waitMs.before, reviewed.before), {
      format: 'DAYS',
      ...worse,
    }),
    kpi('tgt_month_total', overview.current_month.total, null, { link: PAGE }),
    kpi('tgt_waiting_review', overview.awaiting_review, null, { ...worse, link: PAGE }),
    kpi('tgt_reminders_due', overview.reminders_due, null, { ...worse, link: PAGE }),
  ];
}

/** The average of each bucket, 0 where nothing was reported. */
const ratio = (sums: readonly number[], counts: readonly number[]) => sums.map((sum, at) => mean(sum, counts[at]));

function targetTrends(totals: Totals, window: AnalyticsWindow): AnalyticsTrend[] {
  const { set, reported, met, percent, reviewed, due } = totals;
  const missedOn = due.months.map(({ month, day }) => ({
    _id: day,
    value: due.rows.find((row) => row._id === month)?.missed ?? 0,
  }));
  const activity = [
    { key: 'tgt_set', values: set.series },
    { key: 'tgt_reported', values: reported.series },
    { key: 'tgt_reviewed', values: reviewed.series },
  ];
  const results = [
    { key: 'tgt_met', values: met.series },
    { key: 'tgt_below', values: reported.series.map((count, at) => count - met.series[at]) },
    { key: 'tgt_missed', values: seriesFromDays(missedOn, window) },
  ];
  return [
    trend('tgt_activity', window, activity),
    trend('tgt_results', window, results),
    trend(
      'tgt_completion',
      window,
      [{ key: 'tgt_avg_completion', values: ratio(percent.series, reported.series) }],
      'PERCENT'
    ),
  ];
}

interface BreakdownInput {
  overview: Overview;
  percents: readonly PercentRow[];
  months: readonly MonthRow[];
  units: ReadonlyMap<string, number>;
}

function targetBreakdowns({ overview, percents, months, units }: BreakdownInput): AnalyticsBreakdown[] {
  const { assigned, submitted, reviewed } = overview.current_month;
  const statuses = new Map([
    ['ASSIGNED', assigned],
    ['SUBMITTED', submitted],
    ['REVIEWED', reviewed],
  ]);
  const values = percents.flatMap((row) => Array.from({ length: row.count }, () => row._id));
  const perMonth = months.map((row) => ({ key: row._id, label: null, value: mean(row.percent_sum, row.reported) }));
  const named = new Map([...units.keys()].filter(Boolean).map((unit) => [unit, unit]));
  const perUnit = new Map([...units].map(([unit, count]) => [unit || 'none', count]));
  return [
    breakdown('tgt_by_status', fixedSlices(EMPLOYEE_TARGET_STATUSES, statuses), {
      scope: 'ALL_TIME',
      ordered: true,
      link: PAGE,
    }),
    breakdown('tgt_by_completion', bandSlices(values, COMPLETION_BANDS), { ordered: true }),
    breakdown('tgt_by_month', perMonth, { format: 'PERCENT', ordered: true }),
    breakdown('tgt_goals_by_unit', topSlices(perUnit, named)),
  ];
}

/** The ten departments that reported most, added up from their people. Nobody is named. */
function departmentLeaderboard(departments: readonly DepartmentRow[]): AnalyticsLeaderboard {
  return {
    key: 'tgt_top_departments',
    columns: [
      { key: 'tgt_reported', format: 'COUNT' },
      { key: 'tgt_met', format: 'COUNT' },
      { key: 'tgt_met_rate', format: 'PERCENT' },
      { key: 'tgt_avg_completion', format: 'PERCENT' },
      { key: 'tgt_missed', format: 'COUNT' },
    ],
    rows: [...departments]
      .sort((a, b) => b.reported - a.reported || a.name.localeCompare(b.name))
      .slice(0, 10)
      .map((row) => ({
        id: row.name,
        name: row.name,
        caption: null,
        link: TARGETS,
        values: [row.reported, row.met, pct(row.met, row.reported), mean(row.percent_sum, row.reported), row.missed],
      })),
  };
}

export async function staffTargetsAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const { from, to } = window;
  const reminders = await employeeTargetSettingsService.window();
  const [totals, overview, percents, months, units] = await Promise.all([
    loadTotals(window, reminders),
    targetsDashboardService.overview(READER),
    reportsByPercent(from, to),
    reportsByMonth(window),
    goalsByUnit(from, to),
  ]);
  const departments = await departmentRows(from, to, totals.due.months);
  return linkEverything(
    {
      kpis: targetKpis(totals, overview),
      trends: targetTrends(totals, window),
      breakdowns: targetBreakdowns({ overview, percents, months, units: countMap(units) }),
      leaderboard: departmentLeaderboard(departments),
      link: PAGE,
    },
    TARGETS
  );
}
