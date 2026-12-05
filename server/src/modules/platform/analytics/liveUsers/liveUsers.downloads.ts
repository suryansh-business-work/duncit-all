import { loadCoverage, DOWNLOAD_PLATFORMS, type DownloadPlatform } from '../appDownloads/appDownloads.coverage';
import { platformBreakdown } from '../appDownloads/appDownloads.breakdown';
import { todayDownloads } from '../appDownloads/appDownloads.summary';
import { today, type DayRange } from '../appDownloads/appDownloads.days';
import type { LivePlatformFilter } from './liveUsers.place';
import type { LiveWindow } from './liveUsers.window';

/**
 * The stores' OFFICIAL download numbers for the dashboard, read through App
 * Downloads (../appDownloads) — never recomputed here. Every figure keeps its
 * state (REPORTED, PARTIAL, NOT_YET_REPORTED …) and its store zone, because
 * the stores publish one to three days late: "today" is almost always
 * NOT_YET_REPORTED, and the newest published day is shown beside it.
 *
 * Downloads are platform-wide and reported by COUNTRY at most, so they are
 * only read for a reader not held to a place, and never for the mWeb filter
 * (there is no store for the web).
 *
 * Kept for five minutes: the stores sync every six hours, so reading them on
 * every live refresh would be load without news.
 */

const CACHE_MS = 5 * 60_000;
const cache = new Map<string, { at: number; value: Promise<LiveDownloads> }>();

export type LiveDownloads = {
  range: Awaited<ReturnType<typeof platformBreakdown>>;
  today: Awaited<ReturnType<typeof todayDownloads>>;
};

const platformsOf = (platform?: LivePlatformFilter | null): readonly DownloadPlatform[] =>
  platform === 'ANDROID' || platform === 'IOS' ? [platform] : DOWNLOAD_PLATFORMS;

/** The store days a window covers; for all time, from the first day either store's history holds. */
async function storeDaysOf(window: LiveWindow, platforms: readonly DownloadPlatform[]): Promise<DayRange> {
  if (window.storeDays) return window.storeDays;
  const last = today(window.now, window.zone);
  const firsts = (await loadCoverage())
    .filter((cov) => platforms.includes(cov.platform))
    .map((cov) => cov.firstDay)
    .filter((day): day is string => Boolean(day));
  return { from: firsts.length > 0 ? firsts.reduce((a, b) => (a < b ? a : b), firsts[0]) : last, to: last };
}

export function liveDownloads(window: LiveWindow, platform?: LivePlatformFilter | null): Promise<LiveDownloads> | null {
  if (platform === 'MWEB') return null;
  const platforms = platformsOf(platform);
  const key = `${window.range}:${platforms.join(',')}`;
  const hit = cache.get(key);
  if (hit && window.now.getTime() - hit.at < CACHE_MS) return hit.value;
  const value = (async () => {
    const range = await storeDaysOf(window, platforms);
    const [breakdown, todays] = await Promise.all([platformBreakdown(range, platforms), todayDownloads(platforms, window.now)]);
    return { range: breakdown, today: todays };
  })();
  // A failed read is not kept: the next refresh tries again.
  value.catch(() => cache.delete(key));
  cache.set(key, { at: window.now.getTime(), value });
  return value;
}

/** Test seam: forget cached download readings. */
export function resetDownloadCache(): void {
  cache.clear();
}
