import { loadCoverage, rangeState, type StoreCoverage } from '../appDownloads/appDownloads.coverage';
import { dataAgeDays, healthOf } from '../appDownloads/appDownloads.health';
import { emptyObserved, observedFigures, OBSERVED_TOTAL, type ObservedFigures } from '../appDownloads/appDownloads.observed';
import { loadStoreDays, storeFigure, type StoreFigure } from '../appDownloads/appDownloads.store';
import { storeBuckets } from '../appDownloads/appDownloads.trends';
import { ratio, reportedFirstTime } from '../appDownloads/appDownloads.conversion';
import { breakdown, fixedSlices, kpi, trend, type EntityAnalyticsSections } from './shapes';
import { windowDays, type DayRange } from './appInsights.data';
import { bucketOfDay, type AnalyticsWindow } from './window';

/**
 * Analytics > App Downloads as an entity dashboard — the tiles Analytics
 * alerts and daily mails watch. Store tiles add up only the days the stores
 * have published (a download count can grow as a late day lands); the two
 * health tiles exist to be alerted on: how many days old the newest
 * published store day is, and how many store integrations are not OK.
 */

const PLATFORMS = ['ANDROID', 'IOS'] as const;

const downloadsOf = (figures: readonly StoreFigure[], platform?: 'ANDROID' | 'IOS') =>
  figures.filter((f) => !platform || f.platform === platform).reduce((sum, f) => sum + (f.downloads ?? 0), 0);

async function periodFigures(coverage: readonly StoreCoverage[], range: DayRange, zone: string) {
  const [rows, observed] = await Promise.all([loadStoreDays(PLATFORMS, range), observedFigures(range, PLATFORMS, zone, true)]);
  const figures = coverage.map((cov) => storeFigure(cov, rows.get(cov.platform) ?? [], range));
  const total = emptyObserved();
  for (const fig of observed.values()) {
    for (const key of ['first_opens', 'first_opens_android', 'first_opens_ios', 'registrations', 'registrations_app', 'phone_verified'] as const) {
      total[key] += fig[key];
    }
  }
  return { rows, figures, observed, total };
}

type SeriesKey = 'first_opens_android' | 'first_opens_ios' | 'registrations';

const observedSeries = (observed: ReadonlyMap<string, ObservedFigures>, key: SeriesKey, window: AnalyticsWindow) => {
  const sums = new Map<string, number>();
  for (const [day, fig] of observed) {
    if (day === OBSERVED_TOTAL) continue;
    const bucket = bucketOfDay(day, window.granularity);
    sums.set(bucket, (sums.get(bucket) ?? 0) + fig[key]);
  }
  return window.buckets.map((bucket) => sums.get(bucket) ?? 0);
};

export async function appDownloadsAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const days = windowDays(window);
  const coverage = await loadCoverage();
  const [now, before] = await Promise.all([
    periodFigures(coverage, days.current, window.zone),
    periodFigures(coverage, days.previous, window.zone),
  ]);
  const ages = coverage.filter((cov) => cov.configured).map((cov) => dataAgeDays(cov) ?? 0);
  const unhealthy = coverage.filter((cov) => healthOf(cov) !== 'OK').length;
  const conversionNow = ratio(now.total.registrations_app, reportedFirstTime(now.figures));
  const storeSeries = coverage.map((cov) => ({
    key: `ad_store_${cov.platform.toLowerCase()}`,
    values: storeBuckets(now.rows.get(cov.platform) ?? [], rangeState(cov, days.current).covered, window.buckets, window.granularity).downloads.map(
      (value) => value ?? 0
    ),
  }));
  return {
    kpis: [
      kpi('ad_store_downloads', downloadsOf(now.figures), downloadsOf(before.figures)),
      kpi('ad_store_downloads_android', downloadsOf(now.figures, 'ANDROID'), downloadsOf(before.figures, 'ANDROID')),
      kpi('ad_store_downloads_ios', downloadsOf(now.figures, 'IOS'), downloadsOf(before.figures, 'IOS')),
      kpi('ad_first_opens', now.total.first_opens, before.total.first_opens),
      kpi('ad_registrations', now.total.registrations, before.total.registrations),
      kpi('ad_phone_verified', now.total.phone_verified, before.total.phone_verified),
      // Only once every store has reported the whole period: a tile reading 0% would set off a false alert.
      ...(conversionNow === null
        ? []
        : [kpi('ad_download_to_registration', conversionNow, ratio(before.total.registrations_app, reportedFirstTime(before.figures)), { format: 'PERCENT' })]),
      kpi('ad_store_data_age', ages.length > 0 ? Math.max(...ages) : 0, null, { format: 'DAYS', higherIsBetter: false }),
      kpi('ad_stores_not_ok', unhealthy, null, { higherIsBetter: false }),
    ],
    trends: [
      trend('ad_store_downloads_by_platform', window, storeSeries),
      trend('ad_first_opens_by_platform', window, [
        { key: 'ad_store_android', values: observedSeries(now.observed, 'first_opens_android', window) },
        { key: 'ad_store_ios', values: observedSeries(now.observed, 'first_opens_ios', window) },
      ]),
      trend('ad_registrations', window, [{ key: 'ad_registrations', values: observedSeries(now.observed, 'registrations', window) }]),
    ],
    breakdowns: [
      breakdown(
        'ad_store_downloads_by_platform',
        fixedSlices(['ANDROID', 'IOS'], new Map(PLATFORMS.map((p) => [p, downloadsOf(now.figures, p)])))
      ),
      breakdown(
        'ad_first_opens_by_platform',
        fixedSlices(['ANDROID', 'IOS'], new Map([['ANDROID', now.total.first_opens_android], ['IOS', now.total.first_opens_ios]]))
      ),
    ],
    leaderboard: null,
  };
}
