import { bucketOfDay, type AnalyticsGranularity } from '../entity/window';
import { loadCoverage, rangeState, type DownloadPlatform } from './appDownloads.coverage';
import { appZone, eachDay, previousRange, type DayRange } from './appDownloads.days';
import { observedFigures, type ObservedFigures } from './appDownloads.observed';
import { loadStoreDays, type DownloadCounts } from './appDownloads.store';

/**
 * Daily, weekly or monthly lines over a range: each store's official
 * downloads and first-time downloads, and Duncit's first opens and
 * registrations — one series per platform where the number has one. A store
 * bucket none of whose days is published is null (a gap in the line), never
 * 0. With \`compare\`, every series also carries the period just before, bucket
 * by bucket.
 */

export interface DownloadSeries {
  metric: string;
  platform: DownloadPlatform | null;
  values: Array<number | null>;
  previous: Array<number | null> | null;
}

const bucketsOf = (range: DayRange, granularity: AnalyticsGranularity) => [
  ...new Set(eachDay(range).map((day) => bucketOfDay(day, granularity))),
];

type ObservedKey = 'first_opens_android' | 'first_opens_ios' | 'registrations';

/**
 * One store's bucketed counts: a bucket holding at least one published day
 * sums those days (a published day without a row adds 0); a bucket with none
 * is null.
 */
export function storeBuckets(
  rows: ReadonlyArray<{ day: string; counts: DownloadCounts }>,
  covered: DayRange | null,
  buckets: readonly string[],
  granularity: AnalyticsGranularity
): { downloads: Array<number | null>; first_time: Array<number | null> } {
  // A bucket exists only once one of its days is published; its days without a row are real zeros.
  const sums = new Map<string, { downloads: number; first_time: number }>();
  if (covered) {
    for (const day of eachDay(covered)) sums.set(bucketOfDay(day, granularity), { downloads: 0, first_time: 0 });
    for (const row of rows) {
      const sum = sums.get(bucketOfDay(row.day, granularity));
      if (!sum || row.day < covered.from || row.day > covered.to) continue;
      sum.downloads += row.counts.downloads;
      sum.first_time += row.counts.first_time;
    }
  }
  return {
    downloads: buckets.map((b) => sums.get(b)?.downloads ?? null),
    first_time: buckets.map((b) => sums.get(b)?.first_time ?? null),
  };
}

/** Duncit's own per-day figures summed into buckets; days with nothing are real zeros. */
function observedBuckets(observed: ReadonlyMap<string, ObservedFigures>, key: ObservedKey, buckets: readonly string[], granularity: AnalyticsGranularity) {
  const totals = new Map<string, number>();
  for (const [day, fig] of observed) {
    const bucket = bucketOfDay(day, granularity);
    totals.set(bucket, (totals.get(bucket) ?? 0) + fig[key]);
  }
  return buckets.map((b) => totals.get(b) ?? 0);
}

interface SeriesValues {
  metric: string;
  platform: DownloadPlatform | null;
  values: Array<number | null>;
}

async function seriesFor(range: DayRange, granularity: AnalyticsGranularity, platforms: readonly DownloadPlatform[]) {
  const zone = appZone();
  const buckets = bucketsOf(range, granularity);
  const [coverage, rows, observed] = await Promise.all([
    loadCoverage(),
    loadStoreDays(platforms, range),
    observedFigures(range, platforms, zone, true),
  ]);
  const out = new Map<string, SeriesValues>();
  const put = (metric: string, platform: DownloadPlatform | null, values: Array<number | null>) =>
    out.set(`${metric}|${platform ?? ''}`, { metric, platform, values });
  for (const cov of coverage.filter((c) => platforms.includes(c.platform))) {
    const store = storeBuckets(rows.get(cov.platform) ?? [], rangeState(cov, range).covered, buckets, granularity);
    put('store_downloads', cov.platform, store.downloads);
    put('store_first_time', cov.platform, store.first_time);
  }
  if (platforms.includes('ANDROID')) put('first_opens', 'ANDROID', observedBuckets(observed, 'first_opens_android', buckets, granularity));
  if (platforms.includes('IOS')) put('first_opens', 'IOS', observedBuckets(observed, 'first_opens_ios', buckets, granularity));
  put('registrations', null, observedBuckets(observed, 'registrations', buckets, granularity));
  return { buckets, out };
}

export async function downloadTrends(
  range: DayRange,
  granularity: AnalyticsGranularity,
  platforms: readonly DownloadPlatform[],
  compare: boolean
) {
  const current = await seriesFor(range, granularity, platforms);
  const before = compare ? await seriesFor(previousRange(range), granularity, platforms) : null;
  const series: DownloadSeries[] = [...current.out].map(([id, { metric, platform, values }]) => {
    const previous = before?.out.get(id)?.values ?? null;
    return {
      metric,
      platform,
      values,
      previous: previous ? values.map((_v, index) => previous[index] ?? null) : null,
    };
  });
  return { from: range.from, to: range.to, granularity, zone: appZone(), buckets: current.buckets, series };
}
