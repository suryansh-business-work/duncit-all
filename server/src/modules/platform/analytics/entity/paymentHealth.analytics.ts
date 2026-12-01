import { GATEWAY_REFUND_SOURCES } from '@modules/finance/payment/payment.gatewayRefund.model';
import { RESOLUTION_STATES } from '@modules/finance/failedPayment/failedPayment.types';
import { BACKOUT_STATUSES } from '@modules/pods/podMember/backoutRequest.model';
import { consoleLink } from './links';
import { countOf, median, splitPeriod } from './aggregates';
import type { AnalyticsWindow } from './window';
import {
  breakdown,
  countMap,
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
  loadHealthDays,
  loadHealthMix,
  loadHealthOpen,
  OUTCOMES,
  podsWithMostCases,
  refundWaits,
  SENT_REFUNDS,
  type PodCases,
} from './paymentHealth.data';

/**
 * Analytics > Money > Payment Health — whether paying works: how many
 * checkouts end in a payment, the ones that took money and booked nothing, the
 * cases Finance resolves, the webhooks that failed and how fast refunds reach
 * the bank. Money totals are Revenue & Finance's; this page is about the
 * attempts. A checkout counts on the day it started, a case on the day it was
 * opened or closed, a refund on the day it was recorded.
 */

const PAYMENT_LOGS = consoleLink('finance', '/payment-logs');
const FAILED = consoleLink('finance', '/failed-payments');
const REFUND_LOGS = consoleLink('finance', '/user-refund-logs');
const BACKOUTS = consoleLink('finance', '/backout-refunds');
const TRACE = consoleLink('finance', '/payment-trace');

const MONEY: AnalyticsFormat = 'CURRENCY';
const DAY_MS = 86_400_000;
/** Gateway refunds are the one ledger kept in paise. */
const rupees = (paise: number) => Math.round(paise / 100);

type Days = Awaited<ReturnType<typeof loadHealthDays>>;
type Open = Awaited<ReturnType<typeof loadHealthOpen>>;
type Mix = Awaited<ReturnType<typeof loadHealthMix>>;

/** Each stream as this period's line plus both periods' totals. */
const streamsOf = (days: Days, window: AnalyticsWindow) => ({
  started: splitPeriod(days.checkouts, window, countOf),
  captured: splitPeriod(days.checkouts, window, (row) => row.captured),
  unfinished: splitPeriod(days.checkouts, window, (row) => row.unfinished),
  unbooked: splitPeriod(days.checkouts, window, (row) => row.unbooked),
  cases: splitPeriod(days.cases, window, countOf),
  resolved: splitPeriod(days.resolved, window, countOf),
  resolveWait: splitPeriod(days.resolved, window, (row) => row.wait_ms),
  webhooks: splitPeriod(days.webhooks, window, countOf),
  webhookErrors: splitPeriod(days.webhooks, window, (row) => row.errors),
  refunds: splitPeriod(days.refunds, window, countOf),
  refundPaise: splitPeriod(days.refunds, window, (row) => row.amount_paise),
});
type Streams = ReturnType<typeof streamsOf>;

/** Each tile's value for one period — computed identically for both periods. */
const figuresOf = (streams: Streams, period: 'now' | 'before', waits: readonly number[]) => ({
  started: streams.started[period],
  completion_rate: pct(streams.captured[period], streams.started[period]),
  unbooked: streams.unbooked[period],
  cases: streams.cases[period],
  resolve_days: mean(streams.resolveWait[period] / DAY_MS, streams.resolved[period]),
  webhook_errors: streams.webhookErrors[period],
  refunds: streams.refunds[period],
  refund_amount: rupees(streams.refundPaise[period]),
  refund_time: median(waits),
});
type Figures = ReturnType<typeof figuresOf>;

function healthKpis(now: Figures, was: Figures, open: Open): AnalyticsKpi[] {
  const worse = { higherIsBetter: false } as const;
  return [
    kpi('pmt_started', now.started, was.started, { link: PAYMENT_LOGS }),
    kpi('pmt_completion_rate', now.completion_rate, was.completion_rate, { format: 'PERCENT', link: PAYMENT_LOGS }),
    kpi('pmt_unbooked', now.unbooked, was.unbooked, { ...worse, link: FAILED }),
    kpi('pmt_failed_cases', now.cases, was.cases, { ...worse, link: FAILED }),
    kpi('pmt_open_cases', open.cases, null, { ...worse, link: FAILED }),
    kpi('pmt_resolve_days', now.resolve_days, was.resolve_days, { ...worse, format: 'DAYS', link: FAILED }),
    kpi('pmt_webhook_errors', now.webhook_errors, was.webhook_errors, { ...worse, link: TRACE }),
    kpi('pmt_refunds', now.refunds, was.refunds, { ...worse, link: REFUND_LOGS }),
    kpi('pmt_refund_amount', now.refund_amount, was.refund_amount, { ...worse, format: MONEY, link: REFUND_LOGS }),
    kpi('pmt_refund_time', now.refund_time, was.refund_time, { ...worse, format: 'DURATION', link: REFUND_LOGS }),
    kpi('pmt_refunds_pending', open.refunds, null, { ...worse, link: REFUND_LOGS }),
    kpi('pmt_backouts_due', open.backouts, null, { ...worse, link: BACKOUTS }),
  ];
}

function healthTrends(streams: Streams, window: AnalyticsWindow): AnalyticsTrend[] {
  const checkouts = [
    { key: 'pmt_started', values: streams.started.series },
    { key: 'pmt_captured', values: streams.captured.series },
    { key: 'pmt_unfinished', values: streams.unfinished.series },
  ];
  const trouble = [
    { key: 'pmt_failed_cases', values: streams.cases.series },
    { key: 'pmt_unbooked', values: streams.unbooked.series },
    { key: 'pmt_refunds', values: streams.refunds.series },
  ];
  const webhooks = [
    { key: 'pmt_webhooks_received', values: streams.webhooks.series },
    { key: 'pmt_webhook_errors', values: streams.webhookErrors.series },
  ];
  return [
    trend('pmt_checkouts', window, checkouts, 'COUNT', PAYMENT_LOGS),
    trend('pmt_trouble', window, trouble, 'COUNT', FAILED),
    trend('pmt_webhooks', window, webhooks, 'COUNT', TRACE),
  ];
}

/** A gateway's reason code as words: `payment_cancelled` reads "payment cancelled". */
const inWords = (code: string) => code.toLowerCase().replaceAll('_', ' ');

function reasonSlices(rows: Mix['reasons']) {
  const named = rows.map((row) => ({ _id: row._id || 'none', count: row.count }));
  const words = new Map(named.filter((row) => row._id !== 'none').map((row) => [row._id, inWords(row._id)]));
  return topSlices(countMap(named), words);
}

function healthBreakdowns(mix: Mix): AnalyticsBreakdown[] {
  const refundSources = new Map(mix.refundSources.map((row) => [row._id, rupees(row.amount_paise)]));
  return [
    breakdown('pmt_by_outcome', fixedSlices(OUTCOMES, countMap(mix.outcomes)), { ordered: true, link: PAYMENT_LOGS }),
    breakdown('pmt_failure_reasons', reasonSlices(mix.reasons), { link: FAILED }),
    breakdown('pmt_case_results', fixedSlices(RESOLUTION_STATES, countMap(mix.resolutions)), { ordered: true, link: FAILED }),
    breakdown('pmt_refund_status', fixedSlices(SENT_REFUNDS, countMap(mix.refundStates)), { ordered: true, link: REFUND_LOGS }),
    breakdown('pmt_refund_sources', fixedSlices(GATEWAY_REFUND_SOURCES, refundSources), { format: MONEY, link: REFUND_LOGS }),
    breakdown('pmt_backout_status', fixedSlices(BACKOUT_STATUSES, countMap(mix.backouts)), { ordered: true, link: BACKOUTS }),
  ];
}

/** The pods where paying went wrong most. */
const podLeaderboard = (rows: readonly PodCases[]): AnalyticsLeaderboard => ({
  key: 'pmt_top_pods',
  columns: [
    { key: 'pmt_col_cases', format: 'COUNT' },
    { key: 'pmt_col_open', format: 'COUNT' },
    { key: 'pmt_col_attempts', format: 'COUNT' },
    { key: 'pmt_col_amount', format: MONEY },
  ],
  rows: rows.map((row) => {
    const id = row._id.toHexString();
    return {
      id,
      name: row.title,
      caption: null,
      values: [row.cases, row.open, row.attempts, Math.round(row.amount)],
      link: consoleLink('finance', `/pod-finance/${id}`),
    };
  }),
  link: FAILED,
});

export async function paymentHealthAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const [days, open, mix, pods, waits, waitsBefore] = await Promise.all([
    loadHealthDays(window),
    loadHealthOpen(),
    loadHealthMix(window.from, window.to),
    podsWithMostCases(window.from, window.to),
    refundWaits(window.from, window.to),
    refundWaits(window.prevFrom, window.prevTo),
  ]);
  const streams = streamsOf(days, window);
  return linkEverything(
    {
      kpis: healthKpis(figuresOf(streams, 'now', waits), figuresOf(streams, 'before', waitsBefore), open),
      trends: healthTrends(streams, window),
      breakdowns: healthBreakdowns(mix),
      leaderboard: podLeaderboard(pods),
    },
    PAYMENT_LOGS
  );
}
