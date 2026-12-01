import { AD_KINDS, AD_POSITIONS } from '@modules/ads/ads.model';
import { consoleLink } from './links';
import { countOf, splitPeriod, type Tally } from './aggregates';
import { userNames } from './lookups';
import type { AnalyticsWindow } from './window';
import {
  breakdown,
  countMap,
  fixedSlices,
  kpi,
  linkEverything,
  mean,
  pct,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import {
  adsNow,
  reviewDays,
  submittedByKind,
  submittedByMedia,
  submittedByPosition,
  submittedByStatus,
  submittedDays,
  topAdvertisers,
  type AdsNow,
  type AdvertiserRow,
  type PositionRow,
} from './ads.data';

/**
 * Analytics > Ads: the ad requests advertisers send, how Marketing decides on
 * them and how quickly, what they are worth, and what is showing right now.
 */

const PAGE = consoleLink('marketing', '/ads-approvals');
const LIVE = consoleLink('marketing', '/live-ads');

/** The statuses the ads screens show, in the order a request moves through them. */
const SHOWN_STATUSES = ['PENDING', 'APPROVED', 'LIVE', 'EXPIRED', 'REJECTED'] as const;
const MEDIA_TYPES = ['IMAGE', 'VIDEO'] as const;

const DAY_MS = 86_400_000;

async function loadTotals(window: AnalyticsWindow) {
  const [submitted, reviews] = await Promise.all([submittedDays(window), reviewDays(window)]);
  return {
    submitted: splitPeriod(submitted, window, countOf),
    estimated: splitPeriod(submitted, window, (row) => row.estimated),
    approved: splitPeriod(reviews, window, (row) => row.approved),
    rejected: splitPeriod(reviews, window, (row) => row.rejected),
    reviewed: splitPeriod(reviews, window, (row) => row.approved + row.rejected),
    cost: splitPeriod(reviews, window, (row) => row.cost),
    waitMs: splitPeriod(reviews, window, (row) => row.wait_ms),
  };
}

type Totals = Awaited<ReturnType<typeof loadTotals>>;

/** The mean wait for a decision, in days. */
const reviewDaysOf = (ms: number, count: number) => mean(ms / DAY_MS, count);

function adKpis(totals: Totals, now: AdsNow): AnalyticsKpi[] {
  const { submitted, estimated, approved, rejected, reviewed, cost, waitMs } = totals;
  const worse = { higherIsBetter: false };
  return [
    kpi('ads_submitted', submitted.now, submitted.before),
    kpi('ads_approved', approved.now, approved.before),
    kpi('ads_rejected', rejected.now, rejected.before, worse),
    kpi('ads_approval_rate', pct(approved.now, reviewed.now), pct(approved.before, reviewed.before), {
      format: 'PERCENT',
    }),
    kpi('ads_review_days', reviewDaysOf(waitMs.now, reviewed.now), reviewDaysOf(waitMs.before, reviewed.before), {
      format: 'DAYS',
      ...worse,
    }),
    kpi('ads_estimated', estimated.now, estimated.before, { format: 'CURRENCY' }),
    kpi('ads_approved_cost', cost.now, cost.before, { format: 'CURRENCY' }),
    kpi('ads_pending', now.pending, null, worse),
    kpi('ads_overdue', now.overdue, null, worse),
    kpi('ads_live', now.live, null, { link: LIVE }),
    kpi('ads_live_value', now.live_value, null, { format: 'CURRENCY', link: LIVE }),
    kpi('ads_scheduled', now.scheduled, null),
  ];
}

function adTrends(totals: Totals, window: AnalyticsWindow): AnalyticsTrend[] {
  const requests = [
    { key: 'ads_submitted', values: totals.submitted.series },
    { key: 'ads_approved', values: totals.approved.series },
    { key: 'ads_rejected', values: totals.rejected.series },
  ];
  const worth = [
    { key: 'ads_estimated', values: totals.estimated.series },
    { key: 'ads_approved_cost', values: totals.cost.series },
  ];
  return [trend('ads_requests', window, requests), trend('ads_worth', window, worth, 'CURRENCY')];
}

interface BreakdownInput {
  statuses: readonly Tally[];
  positions: readonly PositionRow[];
  kinds: readonly Tally[];
  media: readonly Tally[];
}

function adBreakdowns({ statuses, positions, kinds, media }: BreakdownInput): AnalyticsBreakdown[] {
  const worth = new Map(positions.map((row) => [row._id, row.estimated]));
  return [
    breakdown('ads_by_status', fixedSlices(SHOWN_STATUSES, countMap(statuses)), { ordered: true }),
    breakdown('ads_by_position', fixedSlices(AD_POSITIONS, countMap(positions))),
    breakdown('ads_worth_by_position', fixedSlices(AD_POSITIONS, worth), { format: 'CURRENCY' }),
    breakdown('ads_by_kind', fixedSlices(AD_KINDS, countMap(kinds))),
    breakdown('ads_by_media', fixedSlices(MEDIA_TYPES, countMap(media))),
  ];
}

/** The advertisers whose requests were worth the most: by their brand when their ads name one. */
async function advertiserLeaderboard(advertisers: readonly AdvertiserRow[]): Promise<AnalyticsLeaderboard> {
  const names = await userNames(advertisers.map((row) => row._id.toHexString()));
  return {
    key: 'ads_top_advertisers',
    columns: [
      { key: 'ads_submitted', format: 'COUNT' },
      { key: 'ads_approved', format: 'COUNT' },
      { key: 'ads_rejected', format: 'COUNT' },
      { key: 'ads_estimated', format: 'CURRENCY' },
      { key: 'ads_approved_cost', format: 'CURRENCY' },
    ],
    rows: advertisers.map((row) => {
      const id = row._id.toHexString();
      return {
        id,
        name: row.brand ?? names.get(id) ?? '',
        caption: null,
        link: PAGE,
        values: [row.submitted, row.approved, row.rejected, row.estimated, row.cost],
      };
    }),
  };
}

export async function adsAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const { from, to } = window;
  const now = new Date();
  const [totals, standing, statuses, positions, kinds, media, advertisers] = await Promise.all([
    loadTotals(window),
    adsNow(now),
    submittedByStatus(from, to, now),
    submittedByPosition(from, to),
    submittedByKind(from, to),
    submittedByMedia(from, to),
    topAdvertisers(from, to),
  ]);
  return linkEverything(
    {
      kpis: adKpis(totals, standing),
      trends: adTrends(totals, window),
      breakdowns: adBreakdowns({ statuses, positions, kinds, media }),
      leaderboard: await advertiserLeaderboard(advertisers),
    },
    PAGE
  );
}
