import { EXPENSE_COMPENSATION_STATUSES } from '@modules/finance/expense/expense.model';
import { POD_EXPENSE_CATEGORIES } from '@modules/finance/podExpense/podExpense.model';
import { EMPLOYEE_EXPENSE_CATEGORIES } from '@modules/finance/employeeExpense/employeeExpense.model';
import { consoleLink } from './links';
import { locationNames } from './lookups';
import { countOf, splitPeriod, sumBy } from './aggregates';
import type { AnalyticsWindow } from './window';
import {
  breakdown,
  fixedSlices,
  kpi,
  linkEverything,
  mean,
  pct,
  topSlices,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsFormat,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import {
  citiesOfPods,
  ledgerCategories,
  ledgerCombos,
  ledgerLabels,
  loadExpenseDays,
  loadExpensesOpen,
  podSpend,
  spendCategories,
  type AmountRow,
  type CategoryRow,
  type LedgerCombo,
  type PodSpend,
} from './expenses.data';

/**
 * Analytics > Money > Expenses — what Duncit spends: the company ledger, the
 * cost of running pods and what employees claim back. Spending counts on the
 * date it happened, claims on the day they were filed or decided. Claims are
 * shown by category and in total, never by employee.
 */

const DASHBOARD = consoleLink('finance', '/expenses/dashboard');
const LEDGER = consoleLink('finance', '/ledger');
const POD_EXPENSES = consoleLink('finance', '/pod-expenses');
const CLAIMS = consoleLink('finance', '/employee-expenses');

const MONEY: AnalyticsFormat = 'CURRENCY';
const DAY_MS = 86_400_000;

type Days = Awaited<ReturnType<typeof loadExpenseDays>>;
type Open = Awaited<ReturnType<typeof loadExpensesOpen>>;
type Labels = Record<string, string>;

/** Each stream as this period's line plus both periods' totals. */
const streamsOf = (days: Days, window: AnalyticsWindow) => ({
  company: splitPeriod(days.ledger, window, (row) => row.amount),
  refunds: splitPeriod(days.ledger, window, (row) => row.refunds),
  compensated: splitPeriod(days.ledger, window, (row) => row.compensated),
  pods: splitPeriod(days.pods, window, (row) => row.amount),
  noBill: splitPeriod(days.pods, window, (row) => row.no_bill),
  claims: splitPeriod(days.claims, window, countOf),
  claimed: splitPeriod(days.claims, window, (row) => row.amount),
  decided: splitPeriod(days.decisions, window, countOf),
  approved: splitPeriod(days.decisions, window, (row) => row.approved),
  rejected: splitPeriod(days.decisions, window, (row) => row.rejected),
  approvedAmount: splitPeriod(days.decisions, window, (row) => row.approved_amount),
  wait: splitPeriod(days.decisions, window, (row) => row.wait_ms),
});
type Streams = ReturnType<typeof streamsOf>;

/** Each tile's value for one period — computed identically for both periods. */
const figuresOf = (streams: Streams, period: 'now' | 'before', podCount: number) => ({
  company: Math.round(streams.company[period]),
  refunds: Math.round(streams.refunds[period]),
  compensated: Math.round(streams.compensated[period]),
  pods: Math.round(streams.pods[period]),
  pod_average: mean(streams.pods[period], podCount),
  missing_bills: streams.noBill[period],
  claims: streams.claims[period],
  claim_amount: Math.round(streams.claimed[period]),
  claim_approved: Math.round(streams.approvedAmount[period]),
  claim_days: mean(streams.wait[period] / DAY_MS, streams.decided[period]),
});

function expenseKpis(streams: Streams, open: Open, podCounts: { now: number; before: number }): AnalyticsKpi[] {
  const now = figuresOf(streams, 'now', podCounts.now);
  const was = figuresOf(streams, 'before', podCounts.before);
  const worse = { higherIsBetter: false } as const;
  const spent = { ...worse, format: MONEY };
  return [
    kpi('exp_company', now.company, was.company, { ...spent, link: LEDGER }),
    kpi('exp_refunds', now.refunds, was.refunds, { format: MONEY, link: LEDGER }),
    kpi('exp_compensated', now.compensated, was.compensated, { format: MONEY, link: LEDGER }),
    kpi('exp_owed', open.owed, null, { ...spent, link: DASHBOARD }),
    kpi('exp_pods', now.pods, was.pods, { ...spent, link: POD_EXPENSES }),
    kpi('exp_pod_average', now.pod_average, was.pod_average, { ...spent, link: POD_EXPENSES }),
    kpi('exp_missing_bills', now.missing_bills, was.missing_bills, { ...worse, link: POD_EXPENSES }),
    kpi('exp_claims', now.claims, was.claims, { ...worse, link: CLAIMS }),
    kpi('exp_claim_amount', now.claim_amount, was.claim_amount, { ...spent, link: CLAIMS }),
    kpi('exp_claim_approved', now.claim_approved, was.claim_approved, { ...spent, link: CLAIMS }),
    kpi('exp_claims_waiting', open.claims, null, { ...worse, link: CLAIMS }),
    kpi('exp_claim_days', now.claim_days, was.claim_days, { ...worse, format: 'DAYS', link: CLAIMS }),
  ];
}

function expenseTrends(streams: Streams, window: AnalyticsWindow): AnalyticsTrend[] {
  const spend = [
    { key: 'exp_company', values: streams.company.series },
    { key: 'exp_pods', values: streams.pods.series },
  ];
  const claimMoney = [
    { key: 'exp_claim_amount', values: streams.claimed.series },
    { key: 'exp_claim_approved', values: streams.approvedAmount.series },
  ];
  const claimFlow = [
    { key: 'exp_claims', values: streams.claims.series },
    { key: 'exp_claims_approved', values: streams.approved.series },
    { key: 'exp_claims_rejected', values: streams.rejected.series },
  ];
  return [
    trend('exp_spend', window, spend, MONEY, DASHBOARD),
    trend('exp_claim_money', window, claimMoney, MONEY, CLAIMS),
    trend('exp_claim_flow', window, claimFlow, 'COUNT', CLAIMS),
  ];
}

const amountOf = (row: { amount: number }) => row.amount;
const rounded = (sums: ReadonlyMap<string, number>) =>
  new Map([...sums].map(([key, value]) => [key, Math.round(value)]));

/** Amounts named by Finance's own option list. A key with no option left reads as itself. */
function optionSlices(combos: readonly LedgerCombo[], keyOf: (row: LedgerCombo) => string, labels: Labels) {
  const sums = rounded(sumBy(combos, (row) => keyOf(row) || 'none', amountOf));
  const names = new Map([...sums.keys()].filter((key) => key !== 'none').map((key) => [key, labels[key] ?? key]));
  return topSlices(sums, names);
}

const categorySlices = (keys: readonly string[], rows: readonly AmountRow[]) =>
  fixedSlices(keys, rounded(sumBy(rows, (row) => row._id, amountOf)));

async function citySlices(rows: readonly PodSpend[]) {
  const cityOf = await citiesOfPods(rows);
  const cities = rounded(sumBy(rows, (row) => cityOf(row._id.toHexString()), amountOf));
  return topSlices(cities, await locationNames(cities.keys()));
}

async function expenseBreakdowns(
  combos: readonly LedgerCombo[],
  pods: readonly PodSpend[],
  labels: Awaited<ReturnType<typeof ledgerLabels>>,
  window: AnalyticsWindow
): Promise<AnalyticsBreakdown[]> {
  const [[podCategories, claimCategories], cities] = await Promise.all([
    spendCategories(window.from, window.to),
    citySlices(pods),
  ]);
  const compensation = rounded(sumBy(combos, (row) => row._id.status, amountOf));
  const ledger = { format: MONEY, link: LEDGER };
  const podMoney = { format: MONEY, link: POD_EXPENSES };
  return [
    breakdown('exp_by_relation', optionSlices(combos, (row) => row._id.relation, labels.relations), ledger),
    breakdown('exp_by_method', optionSlices(combos, (row) => row._id.method, labels.methods), ledger),
    breakdown('exp_compensation', fixedSlices(EXPENSE_COMPENSATION_STATUSES, compensation), {
      ...ledger,
      ordered: true,
    }),
    breakdown('exp_pod_categories', categorySlices(POD_EXPENSE_CATEGORIES, podCategories), podMoney),
    breakdown('exp_pod_cities', cities, podMoney),
    breakdown('exp_claim_categories', categorySlices(EMPLOYEE_EXPENSE_CATEGORIES, claimCategories), {
      format: MONEY,
      link: CLAIMS,
    }),
  ];
}

/** The company ledger's ten biggest categories, with their share of the period's `spent`. */
const categoryLeaderboard = (rows: readonly CategoryRow[], spent: number, labels: Labels): AnalyticsLeaderboard => ({
  key: 'exp_top_categories',
  columns: [
    { key: 'exp_col_amount', format: MONEY },
    { key: 'exp_col_share', format: 'PERCENT' },
    { key: 'exp_col_count', format: 'COUNT' },
    { key: 'exp_col_average', format: MONEY },
    { key: 'exp_col_refunds', format: MONEY },
  ],
  rows: rows.map(({ _id, amount, count, refunds }) => ({
    id: _id,
    name: labels[_id] ?? _id,
    caption: null,
    values: [Math.round(amount), pct(amount, spent), count, mean(amount, count), Math.round(refunds)],
    link: LEDGER,
  })),
  link: LEDGER,
});

export async function expensesAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const [days, open, combos, categories, pods, podsBefore, labels] = await Promise.all([
    loadExpenseDays(window),
    loadExpensesOpen(),
    ledgerCombos(window.from, window.to),
    ledgerCategories(window.from, window.to),
    podSpend(window.from, window.to),
    podSpend(window.prevFrom, window.prevTo),
    ledgerLabels(),
  ]);
  const streams = streamsOf(days, window);
  return linkEverything(
    {
      kpis: expenseKpis(streams, open, { now: pods.length, before: podsBefore.length }),
      trends: expenseTrends(streams, window),
      breakdowns: await expenseBreakdowns(combos, pods, labels, window),
      leaderboard: categoryLeaderboard(categories, streams.company.now, labels.categories),
    },
    DASHBOARD
  );
}
