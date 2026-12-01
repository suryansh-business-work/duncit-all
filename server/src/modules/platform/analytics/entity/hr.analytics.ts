import { BANK_REQUEST_STATUSES } from '@modules/hr/bankRequest/bankRequest.model';
import { HR_EMPLOYMENT_TYPES } from '@modules/hr/hr.constants';
import { HR_LEAVE_STATUSES } from '@modules/hr/leave/leave.rules';
import { consoleLink } from './links';
import { countOf, splitPeriod, sumBy, type PeriodTotals, type Tally } from './aggregates';
import { dayKeyIn, seriesFromDays, type AnalyticsWindow } from './window';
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
  approvedLeaveDays,
  bankRequestDays,
  bankStatuses,
  daySpan,
  departmentRows,
  employmentTypes,
  joinerDays,
  leaveDecisions,
  leaveRequestDays,
  leaverDays,
  leaveStatuses,
  pendingBank,
  pendingLeave,
  tenureMonths,
  type DayCount,
  type DepartmentRow,
  type LeaveDay,
} from './hr.data';

/**
 * Analytics > HR: how big the team is and how it changes, the leave people take
 * and how quickly it is decided, and the bank changes waiting for HR. Counts
 * and days only.
 */

const PAGE = consoleLink('hr', '/');
const EMPLOYEES = consoleLink('hr', '/employees');
const LEAVE = consoleLink('hr', '/leave');
const BANK = consoleLink('hr', '/bank-requests');

const DAY_MS = 86_400_000;

/** Months since joining. */
const TENURE_BANDS: Band[] = [0, 6, 12, 24, 60].map((min) => ({ key: `m${min}`, min }));

const daysOff = (row: LeaveDay): DayCount => ({ _id: row._id.date, value: row.days });

/** A department or leave type HR left blank is filed under the console's "Not set". */
const nameKey = (name: string | null) => name || 'none';

async function loadTotals(window: AnalyticsWindow) {
  const current = daySpan(window.from, window.to, window.zone);
  const previous = daySpan(window.prevFrom, window.prevTo, window.zone);
  const [joined, prevJoined, left, prevLeft, leave, prevLeave, requests, decisions, bank] = await Promise.all([
    joinerDays(current),
    joinerDays(previous),
    leaverDays(current),
    leaverDays(previous),
    approvedLeaveDays(current),
    approvedLeaveDays(previous),
    leaveRequestDays(window),
    leaveDecisions(window),
    bankRequestDays(window),
  ]);
  const spanTotals = (now: readonly DayCount[], before: readonly DayCount[]): PeriodTotals => ({
    series: seriesFromDays(now, window),
    now: total(now.map((row) => row.value)),
    before: total(before.map((row) => row.value)),
  });
  return {
    joined: spanTotals(joined, prevJoined),
    left: spanTotals(left, prevLeft),
    leaveRows: leave,
    leaveDays: spanTotals(leave.map(daysOff), prevLeave.map(daysOff)),
    requests: splitPeriod(requests, window, countOf),
    decided: splitPeriod(decisions, window, (row) => row.decided),
    approved: splitPeriod(decisions, window, (row) => row.approved),
    waitMs: splitPeriod(decisions, window, (row) => row.wait_ms),
    bank: splitPeriod(bank, window, countOf),
  };
}

type Totals = Awaited<ReturnType<typeof loadTotals>>;

/** The mean wait for a decision, in days. */
const decisionDays = (ms: number, count: number) => mean(ms / DAY_MS, count);

function hrKpis(totals: Totals, departments: readonly DepartmentRow[], leave: number, bank: number): AnalyticsKpi[] {
  const { joined, left, leaveDays, requests, decided, approved, waitMs } = totals;
  const worse = { higherIsBetter: false };
  return [
    kpi('hr_headcount', total(departments.map((row) => row.headcount)), null, { link: EMPLOYEES }),
    kpi('hr_on_notice', total(departments.map((row) => row.on_notice)), null, { ...worse, link: EMPLOYEES }),
    kpi('hr_joiners', joined.now, joined.before, { link: EMPLOYEES }),
    kpi('hr_leavers', left.now, left.before, { ...worse, link: EMPLOYEES }),
    kpi('hr_leave_requests', requests.now, requests.before, { link: LEAVE }),
    kpi('hr_leave_days', leaveDays.now, leaveDays.before, { format: 'DAYS', ...worse, link: LEAVE }),
    kpi('hr_leave_approval_rate', pct(approved.now, decided.now), pct(approved.before, decided.before), {
      format: 'PERCENT',
      link: LEAVE,
    }),
    kpi('hr_leave_decision_days', decisionDays(waitMs.now, decided.now), decisionDays(waitMs.before, decided.before), {
      format: 'DAYS',
      ...worse,
      link: LEAVE,
    }),
    kpi('hr_leave_pending', leave, null, { ...worse, link: LEAVE }),
    kpi('hr_bank_requests', totals.bank.now, totals.bank.before, { link: BANK }),
    kpi('hr_bank_pending', bank, null, { ...worse, link: BANK }),
  ];
}

function hrTrends(totals: Totals, window: AnalyticsWindow): AnalyticsTrend[] {
  const movement = [
    { key: 'hr_joiners', values: totals.joined.series },
    { key: 'hr_leavers', values: totals.left.series },
  ];
  const requests = [
    { key: 'hr_leave_requests', values: totals.requests.series },
    { key: 'hr_bank_requests', values: totals.bank.series },
  ];
  return [
    trend('hr_movement', window, movement, 'COUNT', EMPLOYEES),
    trend('hr_days_off', window, [{ key: 'hr_leave_days', values: totals.leaveDays.series }], 'DAYS', LEAVE),
    trend('hr_requests', window, requests, 'COUNT', LEAVE),
  ];
}

/** Slices named by the data itself. The one for a blank name is worded by the console. */
function namedSlices(counts: ReadonlyMap<string, number>) {
  const names = [...counts.keys()].filter((key) => key !== 'none');
  return topSlices(counts, new Map(names.map((name) => [name, name])));
}

interface BreakdownInput {
  totals: Totals;
  departments: readonly DepartmentRow[];
  types: readonly Tally[];
  tenure: readonly number[];
  leave: readonly Tally[];
  bank: readonly Tally[];
}

function hrBreakdowns({ totals, departments, types, tenure, leave, bank }: BreakdownInput): AnalyticsBreakdown[] {
  const allTime = { scope: 'ALL_TIME', link: EMPLOYEES } as const;
  const staffed = departments.filter((row) => row.headcount > 0);
  const perDepartment = sumBy(staffed, (row) => nameKey(row._id), (row) => row.headcount);
  const perType = sumBy(totals.leaveRows, (row) => nameKey(row._id.type), (row) => row.days);
  return [
    breakdown('hr_by_department', namedSlices(perDepartment), allTime),
    breakdown('hr_by_employment_type', fixedSlices(HR_EMPLOYMENT_TYPES, countMap(types)), allTime),
    breakdown('hr_by_tenure', bandSlices(tenure, TENURE_BANDS), { ...allTime, ordered: true }),
    breakdown('hr_leave_by_status', fixedSlices(HR_LEAVE_STATUSES, countMap(leave)), { ordered: true, link: LEAVE }),
    breakdown('hr_leave_by_type', namedSlices(perType), { format: 'DAYS', link: LEAVE }),
    breakdown('hr_bank_by_status', fixedSlices(BANK_REQUEST_STATUSES, countMap(bank)), { ordered: true, link: BANK }),
  ];
}

/** The ten largest departments, and who joined or left each in the period. Never a person, and never leave. */
function departmentLeaderboard(departments: readonly DepartmentRow[]): AnalyticsLeaderboard {
  return {
    key: 'hr_top_departments',
    columns: [
      { key: 'hr_headcount', format: 'COUNT' },
      { key: 'hr_joiners', format: 'COUNT' },
      { key: 'hr_leavers', format: 'COUNT' },
    ],
    link: EMPLOYEES,
    rows: departments
      .filter((row): row is DepartmentRow & { _id: string } => Boolean(row._id))
      .sort((a, b) => b.headcount - a.headcount || a._id.localeCompare(b._id))
      .slice(0, 10)
      .map((row) => ({
        id: row._id,
        name: row._id,
        caption: null,
        link: EMPLOYEES,
        values: [row.headcount, row.joiners, row.leavers],
      })),
  };
}

export async function hrAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const { from, to, zone } = window;
  const [totals, departments, types, tenure, leave, bank, leaveWaiting, bankWaiting] = await Promise.all([
    loadTotals(window),
    departmentRows(daySpan(from, to, zone)),
    employmentTypes(),
    tenureMonths(dayKeyIn(new Date(), zone)),
    leaveStatuses(from, to),
    bankStatuses(from, to),
    pendingLeave(),
    pendingBank(),
  ]);
  return linkEverything(
    {
      kpis: hrKpis(totals, departments, leaveWaiting, bankWaiting),
      trends: hrTrends(totals, window),
      breakdowns: hrBreakdowns({ totals, departments, types, tenure, leave, bank }),
      leaderboard: departmentLeaderboard(departments),
    },
    PAGE
  );
}
