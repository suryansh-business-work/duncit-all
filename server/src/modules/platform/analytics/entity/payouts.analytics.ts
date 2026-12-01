import { WITHDRAWER_ROLES } from '@modules/finance/finance/finance.model';
import { APPROVAL_STATES, PAYOUT_STATES, SEND_MONEY_CATEGORIES } from '@modules/finance/payout/payout.model';
import { approvalOf, payoutStatusOf } from '@modules/finance/payout/withdrawal.state';
import { WITHDRAWER_ROLE_BY_KIND } from '@modules/finance/wallet/wallet.model';
import { consoleLink } from './links';
import { countOf, splitPeriod, sumBy } from './aggregates';
import type { AnalyticsWindow } from './window';
import {
  breakdown,
  countMap,
  fixedSlices,
  kpi,
  linkEverything,
  mean,
  pct,
  total,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsFormat,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import {
  loadPayoutDays,
  loadPayoutMix,
  loadPayoutsWaiting,
  RELEASE_STATUSES,
  topPaidOutPods,
  type KindRow,
  type PodPayoutRow,
  type StateCombo,
} from './payouts.data';

/**
 * Analytics > Money > Payouts — the money leaving Duncit: what partners asked
 * to withdraw and were paid, how long it took, what failed at the bank, what
 * Finance sent by hand and the payout requests waiting for a decision.
 * Withdrawals count by when they were asked for or transferred, releases by
 * when they were raised or decided. An approved release only fills a wallet:
 * it is never added to the withdrawals that later empty it.
 */

const WITHDRAWALS = consoleLink('finance', '/withdrawals');
const WITHDRAWAL_LOGS = consoleLink('finance', '/withdrawals/logs');
const SEND_MONEY_LOGS = consoleLink('finance', '/send-money/logs');
const RELEASES = consoleLink('finance', '/payment-release');
const CYCLES = consoleLink('finance', '/payouts');
const POD_FINANCE = consoleLink('finance', '/pod-finance');

const MONEY: AnalyticsFormat = 'CURRENCY';
const DAY_MS = 86_400_000;
/** Every kind of release there is, from the map that names who each one pays. */
const RELEASE_KINDS = Object.keys(WITHDRAWER_ROLE_BY_KIND);
const SENT_CATEGORIES = SEND_MONEY_CATEGORIES.filter((category) => category !== 'SALARY');

type Days = Awaited<ReturnType<typeof loadPayoutDays>>;
type Waiting = Awaited<ReturnType<typeof loadPayoutsWaiting>>;
type Mix = Awaited<ReturnType<typeof loadPayoutMix>>;

/** Each stream as this period's line plus both periods' totals. */
const streamsOf = (days: Days, window: AnalyticsWindow) => ({
  requested: splitPeriod(days.requested, window, countOf),
  requestedAmount: splitPeriod(days.requested, window, (row) => row.amount),
  paid: splitPeriod(days.paid, window, countOf),
  paidAmount: splitPeriod(days.paid, window, (row) => row.amount),
  paidWait: splitPeriod(days.paid, window, (row) => row.wait_ms),
  rejected: splitPeriod(days.rejected, window, countOf),
  sentAmount: splitPeriod(days.sent, window, (row) => row.amount),
  finished: splitPeriod(days.outcomes, window, countOf),
  failed: splitPeriod(days.outcomes, window, (row) => row.failed),
  raised: splitPeriod(days.raised, window, countOf),
  approved: splitPeriod(days.reviews, window, (row) => row.approved),
  declined: splitPeriod(days.reviews, window, (row) => row.rejected),
  reviewed: splitPeriod(days.reviews, window, (row) => row.reviewed),
  reviewWait: splitPeriod(days.reviews, window, (row) => row.wait_ms),
});
type Streams = ReturnType<typeof streamsOf>;

/** Average days of a summed wait. */
const meanDaysOf = (waitMs: number, count: number) => mean(waitMs / DAY_MS, count);
/** Share of the payouts that finished which reached the bank account. */
const successRate = (finished: number, failed: number) => pct(finished - failed, finished);

/** Each tile's value for one period — computed identically for both periods. */
const figuresOf = (streams: Streams, period: 'now' | 'before') => ({
  requested: streams.requested[period],
  requested_amount: Math.round(streams.requestedAmount[period]),
  paid: streams.paid[period],
  paid_amount: Math.round(streams.paidAmount[period]),
  days_to_pay: meanDaysOf(streams.paidWait[period], streams.paid[period]),
  failures: streams.failed[period],
  success_rate: successRate(streams.finished[period], streams.failed[period]),
  sent_amount: Math.round(streams.sentAmount[period]),
  release_days: meanDaysOf(streams.reviewWait[period], streams.reviewed[period]),
});

function payoutKpis(streams: Streams, waiting: Waiting): AnalyticsKpi[] {
  const now = figuresOf(streams, 'now');
  const was = figuresOf(streams, 'before');
  const releasesWaiting = total(waiting.releases.map((row) => row.count));
  const slower = { format: 'DAYS', higherIsBetter: false } as const;
  return [
    kpi('pay_requested', now.requested, was.requested, { link: WITHDRAWALS }),
    kpi('pay_requested_amount', now.requested_amount, was.requested_amount, { format: MONEY, link: WITHDRAWALS }),
    kpi('pay_paid', now.paid, was.paid, { link: WITHDRAWAL_LOGS }),
    kpi('pay_paid_amount', now.paid_amount, was.paid_amount, { format: MONEY, link: WITHDRAWAL_LOGS }),
    kpi('pay_days_to_pay', now.days_to_pay, was.days_to_pay, { ...slower, link: WITHDRAWAL_LOGS }),
    kpi('pay_waiting', waiting.waiting, null, { higherIsBetter: false, link: WITHDRAWALS }),
    kpi('pay_due', waiting.due, null, { higherIsBetter: false, link: CYCLES }),
    kpi('pay_failures', now.failures, was.failures, { higherIsBetter: false, link: WITHDRAWAL_LOGS }),
    kpi('pay_success_rate', now.success_rate, was.success_rate, { format: 'PERCENT', link: WITHDRAWAL_LOGS }),
    kpi('pay_sent_amount', now.sent_amount, was.sent_amount, { format: MONEY, link: SEND_MONEY_LOGS }),
    kpi('pay_release_days', now.release_days, was.release_days, { ...slower, link: RELEASES }),
    kpi('pay_releases_waiting', releasesWaiting, null, { higherIsBetter: false, link: RELEASES }),
  ];
}

function payoutTrends(streams: Streams, window: AnalyticsWindow): AnalyticsTrend[] {
  const requests = [
    { key: 'pay_requested', values: streams.requested.series },
    { key: 'pay_paid', values: streams.paid.series },
    { key: 'pay_rejected', values: streams.rejected.series },
  ];
  const money = [
    { key: 'pay_paid_amount', values: streams.paidAmount.series },
    { key: 'pay_sent_amount', values: streams.sentAmount.series },
  ];
  const releases = [
    { key: 'pay_releases_raised', values: streams.raised.series },
    { key: 'pay_releases_approved', values: streams.approved.series },
    { key: 'pay_releases_rejected', values: streams.declined.series },
  ];
  return [
    trend('pay_withdrawals', window, requests, 'COUNT', WITHDRAWALS),
    trend('pay_money_out', window, money, MONEY, WITHDRAWAL_LOGS),
    trend('pay_releases', window, releases, 'COUNT', RELEASES),
  ];
}

/** The decision and the payment of each request, worked out by the console's own rules. */
function statusCounts(states: readonly StateCombo[]) {
  const asStored = states.map(({ _id, count }) => ({
    count,
    row: {
      status: _id.status,
      amount: 0,
      approval_status: _id.approval,
      payout: _id.payout ? { status: _id.payout } : null,
    },
  }));
  return {
    decisions: sumBy(asStored, ({ row }) => approvalOf(row), ({ count }) => count),
    // A request no payout was started for has no answer from the bank, so it is in none of the slices.
    payments: sumBy(asStored, ({ row }) => payoutStatusOf(row) ?? 'none', ({ count }) => count),
  };
}

const rupeesBy = (rows: readonly KindRow[]) => new Map(rows.map((row) => [row._id, Math.round(row.amount)]));

function payoutBreakdowns(mix: Mix, waiting: Waiting): AnalyticsBreakdown[] {
  const { decisions, payments } = statusCounts(mix.states);
  const states = { ordered: true, link: WITHDRAWALS };
  const paid = { format: MONEY, link: WITHDRAWAL_LOGS };
  return [
    breakdown('pay_by_decision', fixedSlices(APPROVAL_STATES, decisions), states),
    breakdown('pay_by_payment', fixedSlices(PAYOUT_STATES, payments), states),
    breakdown('pay_by_role', fixedSlices(WITHDRAWER_ROLES, rupeesBy(mix.roles)), paid),
    breakdown('pay_release_status', fixedSlices(RELEASE_STATUSES, countMap(mix.releases)), { ordered: true, link: RELEASES }),
    breakdown('pay_release_kinds', fixedSlices(RELEASE_KINDS, rupeesBy(waiting.releases)), {
      format: MONEY,
      scope: 'ALL_TIME',
      link: RELEASES,
    }),
    breakdown('pay_send_categories', fixedSlices(SENT_CATEGORIES, rupeesBy(mix.categories)), {
      format: MONEY,
      link: SEND_MONEY_LOGS,
    }),
  ];
}

/** The pods that paid out the most in the period, and what Finance took off their requests. */
const podLeaderboard = (rows: readonly PodPayoutRow[]): AnalyticsLeaderboard => ({
  key: 'pay_top_pods',
  columns: [
    { key: 'pay_col_released', format: MONEY },
    { key: 'pay_col_payouts', format: 'COUNT' },
    { key: 'pay_col_requested', format: MONEY },
    { key: 'pay_col_cut', format: MONEY },
  ],
  rows: rows.map((row) => {
    const id = row._id.toHexString();
    const amounts = [Math.round(row.requested), Math.round(row.requested - row.released)];
    return {
      id,
      name: row.title,
      caption: null,
      values: [Math.round(row.released), row.payouts, ...amounts],
      link: consoleLink('finance', `/pod-finance/${id}`),
    };
  }),
  link: POD_FINANCE,
});

export async function payoutsAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const [days, waiting, mix, pods] = await Promise.all([
    loadPayoutDays(window),
    loadPayoutsWaiting(new Date()),
    loadPayoutMix(window.from, window.to),
    topPaidOutPods(window.from, window.to),
  ]);
  const streams = streamsOf(days, window);
  return linkEverything(
    {
      kpis: payoutKpis(streams, waiting),
      trends: payoutTrends(streams, window),
      breakdowns: payoutBreakdowns(mix, waiting),
      leaderboard: podLeaderboard(pods),
    },
    WITHDRAWALS
  );
}
