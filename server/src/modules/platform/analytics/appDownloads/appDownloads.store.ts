import { AppInsightDayModel } from '../appInsights/appInsights.model';
import { APPLE_METRICS, PLAY_METRICS, type AppInsightDimension } from '../appInsights/appInsights.metrics';
import { rangeState, STORE_OF, type DownloadDataState, type DownloadPlatform, type StoreCoverage } from './appDownloads.coverage';
import type { DayRange } from './appDownloads.days';

/**
 * The stores' official download numbers, read from App Insights' history.
 *
 * Google Play — downloads: Daily Device Installs (every device the app was
 * installed on, reinstalls included); first-time: Daily User Installs (users
 * installing on their first device). Google reports no redownload count, so
 * it stays null — never derived.
 * App Store — first-time: First-time downloads; redownloads: Redownloads;
 * downloads: the two together. Updates are not downloads and are left out.
 */

export interface DownloadCounts {
  downloads: number;
  first_time: number;
  /** Null where the store does not report it (Google Play). */
  redownloads: number | null;
}

export interface StoreFigure {
  platform: DownloadPlatform;
  store: string;
  downloads: number | null;
  first_time: number | null;
  redownloads: number | null;
  state: DownloadDataState;
  days_requested: number;
  days_reported: number;
  /** The store days the numbers cover; null when none are published. */
  from: string | null;
  to: string | null;
  report_zone: string;
}

type Metrics = Record<string, number | undefined>;
const num = (m: Metrics, key: string) => (typeof m[key] === 'number' && Number.isFinite(m[key]) ? (m[key] as number) : 0);

/** One stored day's metrics as download counts for its platform. */
export function countsOf(platform: DownloadPlatform, m: Metrics): DownloadCounts {
  if (platform === 'ANDROID') {
    return { downloads: num(m, PLAY_METRICS.deviceInstalls), first_time: num(m, PLAY_METRICS.newInstalls), redownloads: null };
  }
  const first = num(m, APPLE_METRICS.firstDownloads);
  const again = num(m, APPLE_METRICS.redownloads);
  return { downloads: first + again, first_time: first, redownloads: again };
}

export const ZERO: Readonly<Record<DownloadPlatform, DownloadCounts>> = {
  ANDROID: { downloads: 0, first_time: 0, redownloads: null },
  IOS: { downloads: 0, first_time: 0, redownloads: 0 },
};

/** Adds counts; a null redownload stays null. */
export const plus = (a: DownloadCounts, b: DownloadCounts): DownloadCounts => ({
  downloads: a.downloads + b.downloads,
  first_time: a.first_time + b.first_time,
  redownloads: a.redownloads === null || b.redownloads === null ? null : a.redownloads + b.redownloads,
});

/** Per platform, the stored rows of one slice over a range of store days, as day (or slice key) → counts. */
export async function loadStoreDays(
  platforms: readonly DownloadPlatform[],
  range: DayRange,
  dimension: AppInsightDimension = 'TOTAL'
): Promise<Map<DownloadPlatform, Array<{ day: string; key: string; counts: DownloadCounts }>>> {
  const out = new Map<DownloadPlatform, Array<{ day: string; key: string; counts: DownloadCounts }>>();
  await Promise.all(
    platforms.map(async (platform) => {
      const docs = await AppInsightDayModel.find({ store: STORE_OF[platform], dimension, day: { $gte: range.from, $lte: range.to } })
        .select('day key m')
        .sort({ day: 1 })
        .lean<Array<{ day: string; key: string; m: Metrics }>>();
      out.set(platform, docs.map((doc) => ({ day: doc.day, key: doc.key ?? '', counts: countsOf(platform, doc.m ?? {}) })));
    })
  );
  return out;
}

/** A platform's figure over a range: the counts of its published days, with the range's state. */
export function storeFigure(
  coverage: StoreCoverage,
  rows: ReadonlyArray<{ day: string; counts: DownloadCounts }>,
  range: DayRange
): StoreFigure {
  const state = rangeState(coverage, range);
  const base = {
    platform: coverage.platform,
    store: coverage.store,
    state: state.state,
    days_requested: state.daysRequested,
    days_reported: state.daysReported,
    from: state.covered?.from ?? null,
    to: state.covered?.to ?? null,
    report_zone: coverage.zone,
  };
  const covered = state.covered;
  if (!covered) return { ...base, downloads: null, first_time: null, redownloads: null };
  const sum = rows
    .filter((row) => row.day >= covered.from && row.day <= covered.to)
    .reduce((acc, row) => plus(acc, row.counts), ZERO[coverage.platform]);
  return { ...base, ...sum };
}

/** Both stores together — only when each is fully reported; otherwise null, never a half-total. */
export function combinedDownloads(figures: readonly StoreFigure[]): number | null {
  if (figures.length === 0 || figures.some((figure) => figure.state !== 'REPORTED')) return null;
  return figures.reduce((sum, figure) => sum + (figure.downloads ?? 0), 0);
}
