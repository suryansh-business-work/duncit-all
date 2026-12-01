import { REEL_EXPORT_ENGINES, REEL_EXPORT_STATUSES } from '@modules/ai/reel/reel.export.model';
import { POD_BANNER_SIZES } from '@modules/crm/marketing/podBanner/podBanner.types';
import { MEDIA_ASSET_KINDS } from '@modules/crm/marketing/mediaAsset/mediaAsset.types';
import { OCCASION_REGIONS } from '@modules/crm/marketing/occasions/occasion.types';
import { POD_PROMO_STATUSES } from '@modules/crm/marketing/podPromo/podPromo.types';
import { consoleLink } from './links';
import type { AnalyticsWindow } from './window';
import { countOf, median, splitPeriod, sumBy, type CountRow, type PeriodTotals } from './aggregates';
import {
  breakdown,
  fixedSlices,
  kpi,
  linkEverything,
  pct,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import {
  bannerDays,
  bannersBySize,
  countScheduledLooks,
  exportDays,
  exportMix,
  loadExportTimes,
  loadReelFigures,
  looksByRegion,
  mediaByKind,
  mediaDays,
  promoDays,
  promosByStatus,
  reelDays,
  type ExportMix,
} from './contentStudio.data';

/**
 * Analytics > Content Studio: what Marketing made. Reels and their exports,
 * pod banners, the Media Library, occasion looks and pod promotions, and what
 * the reels and promotions brought in once they were out.
 */

const PAGE = consoleLink('marketing', '/analytics/content');
const REELS = consoleLink('marketing', '/studio/reels');
const BANNERS = consoleLink('marketing', '/studio/banners');
const MEDIA = consoleLink('marketing', '/studio/media');
const PROMOS = consoleLink('marketing', '/publish/pod-promos');
const OCCASIONS = consoleLink('marketing', '/occasions');

type ReelFigures = Awaited<ReturnType<typeof loadReelFigures>>;

interface Made {
  reels: PeriodTotals;
  banners: PeriodTotals;
  media: PeriodTotals;
  exports: PeriodTotals;
  ready: PeriodTotals;
  failed: PeriodTotals;
  promos: PeriodTotals;
  bookings: PeriodTotals;
  revenue: PeriodTotals;
}

async function loadMade(window: AnalyticsWindow): Promise<Made> {
  const [reels, banners, media, exports, promos] = await Promise.all([
    reelDays(window),
    bannerDays(window),
    mediaDays(window),
    exportDays(window),
    promoDays(window),
  ]);
  const counted = (rows: readonly CountRow[]) => splitPeriod(rows, window, countOf);
  return {
    reels: counted(reels),
    banners: counted(banners),
    media: counted(media),
    exports: splitPeriod(exports, window, (row) => row.exports),
    ready: splitPeriod(exports, window, (row) => row.ready),
    failed: splitPeriod(exports, window, (row) => row.failed),
    promos: splitPeriod(promos, window, (row) => row.promos),
    bookings: splitPeriod(promos, window, (row) => row.bookings),
    revenue: splitPeriod(promos, window, (row) => row.revenue),
  };
}

interface Edges<T> {
  now: T;
  before: T;
}

interface KpiInput {
  made: Made;
  posted: Edges<ReelFigures>;
  exportTimes: Edges<number[]>;
  looks: number;
}

function studioKpis({ made, posted, exportTimes, looks }: KpiInput): AnalyticsKpi[] {
  const { reels, banners, media, exports, ready, failed, promos, bookings, revenue } = made;
  const reelLink = { link: REELS };
  const promoLink = { link: PROMOS };
  // An export still going, or one somebody stopped, has no outcome to count either way.
  const success = (period: 'now' | 'before') => pct(ready[period], ready[period] + failed[period]);
  return [
    kpi('cst_reels', reels.now, reels.before, reelLink),
    kpi('cst_reels_posted', posted.now.posted, posted.before.posted),
    kpi('cst_reel_views', posted.now.views, posted.before.views),
    kpi('cst_exports', exports.now, exports.before, reelLink),
    kpi('cst_export_success', success('now'), success('before'), { ...reelLink, format: 'PERCENT' }),
    kpi('cst_export_time', median(exportTimes.now), median(exportTimes.before), {
      ...reelLink,
      format: 'DURATION',
      higherIsBetter: false,
    }),
    kpi('cst_banners', banners.now, banners.before, { link: BANNERS }),
    kpi('cst_media_added', media.now, media.before, { link: MEDIA }),
    kpi('cst_promos', promos.now, promos.before, promoLink),
    kpi('cst_promo_bookings', bookings.now, bookings.before, promoLink),
    kpi('cst_promo_revenue', Math.round(revenue.now), Math.round(revenue.before), { ...promoLink, format: 'CURRENCY' }),
    kpi('cst_looks_scheduled', looks, null, { link: OCCASIONS }),
  ];
}

function studioTrends(made: Made, window: AnalyticsWindow): AnalyticsTrend[] {
  const created = [
    { key: 'cst_reels', values: made.reels.series },
    { key: 'cst_banners', values: made.banners.series },
    { key: 'cst_media_added', values: made.media.series },
  ];
  const exports = [
    { key: 'cst_exports_ready', values: made.ready.series },
    { key: 'cst_exports_failed', values: made.failed.series },
  ];
  const promotions = [
    { key: 'cst_promos', values: made.promos.series },
    { key: 'cst_promo_bookings', values: made.bookings.series },
  ];
  return [
    trend('cst_made', window, created),
    trend('cst_export_results', window, exports, 'COUNT', REELS),
    trend('cst_promotions', window, promotions, 'COUNT', PROMOS),
  ];
}

const exportsBy = (mix: readonly ExportMix[], key: 'status' | 'engine') =>
  sumBy(
    mix,
    (row) => row._id[key],
    (row) => row.count
  );

async function studioBreakdowns({ from, to }: AnalyticsWindow): Promise<AnalyticsBreakdown[]> {
  const [mix, sizes, kinds, promos, regions] = await Promise.all([
    exportMix(from, to),
    bannersBySize(from, to),
    mediaByKind(),
    promosByStatus(),
    looksByRegion(),
  ]);
  const standing = { scope: 'ALL_TIME' } as const;
  return [
    breakdown('cst_exports_by_status', fixedSlices(REEL_EXPORT_STATUSES, exportsBy(mix, 'status')), { ordered: true, link: REELS }),
    breakdown('cst_exports_by_engine', fixedSlices(REEL_EXPORT_ENGINES, exportsBy(mix, 'engine')), { link: REELS }),
    breakdown('cst_banners_by_size', fixedSlices(POD_BANNER_SIZES, sizes), { link: BANNERS }),
    breakdown('cst_media_by_kind', fixedSlices(MEDIA_ASSET_KINDS, kinds), { ...standing, link: MEDIA }),
    breakdown('cst_promos_by_status', fixedSlices(POD_PROMO_STATUSES, promos), { ...standing, ordered: true, link: PROMOS }),
    breakdown('cst_looks_by_region', fixedSlices(OCCASION_REGIONS, regions), { ...standing, link: OCCASIONS }),
  ];
}

/** The ten most viewed reels of the ones posted in the period. A reel deleted since has no name left, and no page to open. */
function reelLeaderboard({ top }: ReelFigures): AnalyticsLeaderboard {
  return {
    key: 'cst_top_reels',
    columns: [
      { key: 'cst_reel_networks', format: 'COUNT' },
      { key: 'cst_reel_views', format: 'COUNT' },
      { key: 'cst_reel_engagement', format: 'COUNT' },
    ],
    link: PAGE,
    rows: top.map((reel) => ({
      id: reel.id,
      name: reel.name || reel.id,
      caption: null,
      link: reel.name ? consoleLink('marketing', `/studio/reels/${reel.id}`) : null,
      values: [reel.networks, reel.views, reel.engagement],
    })),
  };
}

export async function contentStudioAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const { from, to, prevFrom, prevTo, zone } = window;
  const [made, breakdowns, postedNow, postedBefore] = await Promise.all([
    loadMade(window),
    studioBreakdowns(window),
    loadReelFigures(from, to, zone),
    loadReelFigures(prevFrom, prevTo, zone),
  ]);
  const [timesNow, timesBefore, looks] = await Promise.all([
    loadExportTimes(from, to),
    loadExportTimes(prevFrom, prevTo),
    countScheduledLooks(new Date()),
  ]);
  return linkEverything(
    {
      kpis: studioKpis({
        made,
        posted: { now: postedNow, before: postedBefore },
        exportTimes: { now: timesNow, before: timesBefore },
        looks,
      }),
      trends: studioTrends(made, window),
      breakdowns,
      leaderboard: reelLeaderboard(postedNow),
    },
    PAGE
  );
}
