import { addDays, appZone, instantsOf, today } from '../appDownloads/appDownloads.days';
import type { DayRange } from '../appDownloads/appDownloads.days';

/**
 * The period a Real-Time Users reading covers, on the admin's own days
 * (Admin > Settings time zone), and the equal period just before it that
 * growth is measured against.
 *
 * TODAY runs from the zone's midnight to now and is compared with yesterday
 * up to the same time of day — never with a whole yesterday, which would make
 * every morning look like a collapse. ALL_TIME has no period before it.
 */

export const LIVE_RANGES = ['TODAY', 'LAST_24_HOURS', 'LAST_7_DAYS', 'LAST_30_DAYS', 'ALL_TIME'] as const;
export type LiveRange = (typeof LIVE_RANGES)[number];

export type LiveGranularity = 'HOUR' | 'DAY' | 'MONTH';

export interface LiveWindow {
  range: LiveRange;
  zone: string;
  now: Date;
  /** Start of the period; null for all time. */
  start: Date | null;
  /** Start of the period before; null for all time. */
  previousStart: Date | null;
  /** End of the period before (exclusive) — the same instant before `now`. */
  previousEnd: Date | null;
  /** The zone's midnight today, for "registered today". */
  todayStart: Date;
  granularity: LiveGranularity;
  /** The store days the period covers, for download figures (store days carry the same dates). */
  storeDays: DayRange | null;
}

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

const back = (now: Date, ms: number) => new Date(now.getTime() - ms);

export function liveWindow(range: LiveRange, now = new Date(), zone = appZone()): LiveWindow {
  const day = today(now, zone);
  const todayStart = instantsOf({ from: day, to: day }, zone).start;
  const base = { range, zone, now, todayStart };
  switch (range) {
    case 'TODAY': {
      const sinceMidnight = now.getTime() - todayStart.getTime();
      const previousStart = back(todayStart, DAY_MS);
      return {
        ...base,
        start: todayStart,
        previousStart,
        previousEnd: new Date(previousStart.getTime() + sinceMidnight),
        granularity: 'HOUR',
        storeDays: { from: day, to: day },
      };
    }
    case 'LAST_24_HOURS':
      return withLength(base, DAY_MS, 'HOUR', { from: addDays(day, -1), to: day });
    case 'LAST_7_DAYS':
      return withLength(base, 7 * DAY_MS, 'DAY', { from: addDays(day, -6), to: day });
    case 'LAST_30_DAYS':
      return withLength(base, 30 * DAY_MS, 'DAY', { from: addDays(day, -29), to: day });
    default:
      return { ...base, start: null, previousStart: null, previousEnd: null, granularity: 'MONTH', storeDays: null };
  }
}

function withLength(
  base: Pick<LiveWindow, 'range' | 'zone' | 'now' | 'todayStart'>,
  length: number,
  granularity: LiveGranularity,
  storeDays: DayRange
): LiveWindow {
  const start = back(base.now, length);
  return { ...base, start, previousStart: back(start, length), previousEnd: start, granularity, storeDays };
}

/** Change against the period before, in percent (one decimal); null when there is nothing to compare with. */
export function growthPct(current: number, previous: number | null): number | null {
  if (previous === null || previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}
