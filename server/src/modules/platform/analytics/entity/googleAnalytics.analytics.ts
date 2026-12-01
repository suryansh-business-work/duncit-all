import type { GaRange, GaReport, GaRow } from '@modules/platform/googleAnalytics/googleAnalytics.gateway';
import { gaActiveNow, gaPropertyOf, gaReports } from '@modules/platform/googleAnalytics/googleAnalytics.source';
import { DEFAULT_WEBSITE } from '@modules/platform/googleAnalytics/googleAnalytics.model';
import { externalLink } from './links';
import {
  breakdown,
  kpi,
  linkEverything,
  round1,
  trend,
  type AnalyticsFormat,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsSlice,
  type EntityAnalyticsSections,
} from './shapes';
import type { AnalyticsGranularity, AnalyticsWindow } from './window';
import { windowDays } from './appInsights.data';

/**
 * Analytics > Google Analytics — one Duncit website's traffic, read from its
 * own GA4 property in Google's definitions. Nothing is stored here: the numbers
 * are Google's, so they match what its console shows. Days are the property's
 * own, and Google is still counting today.
 */

/** The Data API ranks people, sessions and views; every split on the page shows the first ten. */
const TOP = 10;
const CURRENT = 'current';
const PREVIOUS = 'previous';
const DAY_MS = 24 * 60 * 60 * 1000;

const TOTAL_METRICS = [
  'activeUsers',
  'newUsers',
  'sessions',
  'screenPageViews',
  'screenPageViewsPerSession',
  'averageSessionDuration',
  'engagementRate',
  'bounceRate',
  'eventCount',
  'keyEvents',
] as const;
type TotalMetric = (typeof TOTAL_METRICS)[number];

interface Tile {
  key: string;
  metric: TotalMetric;
  /** Google's unit into ours: a share into a percentage, seconds into milliseconds. */
  scale?: number;
  format?: AnalyticsFormat;
  higherIsBetter?: boolean;
}

const TILES: readonly Tile[] = [
  { key: 'ga_users', metric: 'activeUsers' },
  { key: 'ga_new_users', metric: 'newUsers' },
  { key: 'ga_sessions', metric: 'sessions' },
  { key: 'ga_page_views', metric: 'screenPageViews' },
  { key: 'ga_pages_per_session', metric: 'screenPageViewsPerSession', format: 'DECIMAL' },
  { key: 'ga_session_duration', metric: 'averageSessionDuration', scale: 1000, format: 'DURATION' },
  { key: 'ga_engagement_rate', metric: 'engagementRate', scale: 100, format: 'PERCENT' },
  { key: 'ga_bounce_rate', metric: 'bounceRate', scale: 100, format: 'PERCENT', higherIsBetter: false },
  { key: 'ga_events', metric: 'eventCount' },
  { key: 'ga_key_events', metric: 'keyEvents' },
];

const TREND_METRICS = ['activeUsers', 'newUsers', 'sessions', 'screenPageViews', 'engagementRate', 'averageSessionDuration'] as const;

/** The splits: what each is keyed by, what it counts, and whether the console names its values itself. */
const SPLITS = [
  { key: 'ga_channels', dimension: 'sessionDefaultChannelGroup', metric: 'sessions', coded: false },
  { key: 'ga_sources', dimension: 'sessionSourceMedium', metric: 'sessions', coded: false },
  { key: 'ga_countries', dimension: 'countryId', metric: 'activeUsers', coded: true },
  { key: 'ga_cities', dimension: 'city', metric: 'activeUsers', coded: false },
  { key: 'ga_devices', dimension: 'deviceCategory', metric: 'activeUsers', coded: true },
  { key: 'ga_browsers', dimension: 'browser', metric: 'activeUsers', coded: false },
  { key: 'ga_visitors', dimension: 'newVsReturning', metric: 'activeUsers', coded: true },
] as const;

const PAGE_METRICS = ['screenPageViews', 'activeUsers', 'userEngagementDuration'] as const;

/** Grouping by Google's own week or month counts a person once in it; adding its days up would not. */
const BUCKET_DIMENSION: Record<AnalyticsGranularity, string> = {
  DAY: 'date',
  WEEK: 'isoYearIsoWeek',
  MONTH: 'yearMonth',
};

/** The Monday an ISO week (`202548`) starts on. */
function isoWeekStart(yearWeek: string): string {
  const jan4 = Date.UTC(Number(yearWeek.slice(0, 4)), 0, 4);
  const sinceMonday = (new Date(jan4).getUTCDay() + 6) % 7;
  const weeks = Number(yearWeek.slice(4)) - 1;
  return new Date(jan4 + (weeks * 7 - sinceMonday) * DAY_MS).toISOString().slice(0, 10);
}

/** Google's date, week or month as the first day of the bucket it is (`yyyy-MM-dd`). */
function bucketOf(key: string, granularity: AnalyticsGranularity): string {
  if (granularity === 'WEEK') return isoWeekStart(key);
  if (granularity === 'MONTH') return `${key.slice(0, 4)}-${key.slice(4, 6)}-01`;
  return `${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6, 8)}`;
}

function requestsFor(window: AnalyticsWindow): GaReport[] {
  const days = windowDays(window);
  const current: GaRange = { name: CURRENT, ...days.current };
  const ranked = (dimension: string, metrics: readonly string[]): GaReport => ({
    ranges: [current],
    dimensions: [dimension],
    metrics,
    orderBy: metrics[0],
    limit: TOP,
  });
  return [
    { ranges: [current, { name: PREVIOUS, ...days.previous }], metrics: TOTAL_METRICS },
    { ranges: [current], dimensions: [BUCKET_DIMENSION[window.granularity]], metrics: TREND_METRICS },
    ranked('pagePath', PAGE_METRICS),
    ...SPLITS.map((split) => ranked(split.dimension, [split.metric])),
  ];
}

/** One range's totals; null when Google has nothing at all for it, which is not the same as zero. */
const totalsOf = (rows: readonly GaRow[], range: string): number[] | null =>
  rows.find((row) => row.keys.at(-1) === range)?.values ?? null;

const scaled = (value: number, scale: number) => round1(value * scale);

function tiles(rows: readonly GaRow[], activeNow: number): AnalyticsKpi[] {
  const now = totalsOf(rows, CURRENT);
  const before = totalsOf(rows, PREVIOUS);
  const read = (totals: number[] | null, tile: Tile) => {
    const value = totals?.[TOTAL_METRICS.indexOf(tile.metric)];
    return value === undefined ? null : scaled(value, tile.scale ?? 1);
  };
  return [
    kpi('ga_active_now', activeNow, null),
    ...TILES.map((tile) =>
      kpi(tile.key, read(now, tile) ?? 0, read(before, tile), { format: tile.format, higherIsBetter: tile.higherIsBetter })
    ),
  ];
}

/** One trend metric per bucket of the period, zeroes included. */
function seriesReader(rows: readonly GaRow[], window: AnalyticsWindow) {
  const byBucket = new Map(rows.map((row) => [bucketOf(row.keys[0], window.granularity), row.values]));
  return (metric: (typeof TREND_METRICS)[number], scale = 1) =>
    window.buckets.map((bucket) => scaled(byBucket.get(bucket)?.[TREND_METRICS.indexOf(metric)] ?? 0, scale));
}

const NOT_SET = new Set(['', '(not set)']);

/** A split's rows as slices: what Google could not tell is one "not set" slice. */
function slicesOf(rows: readonly GaRow[], coded: boolean): AnalyticsSlice[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const [name] = row.keys;
    const key = NOT_SET.has(name) ? 'none' : name;
    counts.set(key, (counts.get(key) ?? 0) + row.values[0]);
  }
  return [...counts].map(([key, value]) => ({ key, label: coded || key === 'none' ? null : key, value }));
}

/** The pages seen most, with how long a person was engaged on each. */
function pageBoard(rows: readonly GaRow[]): AnalyticsLeaderboard {
  return {
    key: 'ga_pages',
    columns: [
      { key: 'ga_page_col_views', format: 'COUNT' },
      { key: 'ga_page_col_users', format: 'COUNT' },
      { key: 'ga_page_col_engagement', format: 'DURATION' },
    ],
    rows: rows.map((row) => {
      const [path] = row.keys;
      const [views, users, engagedSeconds] = row.values;
      const engagedMs = users > 0 ? Math.round((engagedSeconds / users) * 1000) : null;
      return { id: path, name: path, caption: null, values: [views, users, engagedMs] };
    }),
  };
}

export async function googleAnalyticsAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const source = await gaPropertyOf(window.site ?? DEFAULT_WEBSITE);
  const [[totals, trends, pages, ...splits], activeNow] = await Promise.all([
    gaReports(source, requestsFor(window)),
    gaActiveNow(source),
  ]);
  const series = seriesReader(trends, window);
  const sections: EntityAnalyticsSections = {
    kpis: tiles(totals, activeNow),
    trends: [
      trend('ga_audience', window, [
        { key: 'ga_users', values: series('activeUsers') },
        { key: 'ga_new_users', values: series('newUsers') },
      ]),
      trend('ga_traffic', window, [
        { key: 'ga_sessions', values: series('sessions') },
        { key: 'ga_page_views', values: series('screenPageViews') },
      ]),
      trend('ga_engagement', window, [{ key: 'ga_engagement_rate', values: series('engagementRate', 100) }], 'PERCENT'),
      trend('ga_duration', window, [{ key: 'ga_session_duration', values: series('averageSessionDuration', 1000) }], 'DURATION'),
    ],
    breakdowns: SPLITS.map((split, index) => breakdown(split.key, slicesOf(splits[index], split.coded))),
    leaderboard: pageBoard(pages),
  };
  const propertyId = source.property.replace('properties/', '');
  return linkEverything(sections, externalLink(`https://analytics.google.com/analytics/web/#/p${propertyId}/reports/intelligenthome`));
}
