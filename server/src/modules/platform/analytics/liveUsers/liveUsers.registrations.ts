import { fromZonedTime, toZonedTime } from 'date-fns-tz';
import { UserModel } from '@modules/access/user/user.model';
import type { LivePlatformFilter } from './liveUsers.place';
import type { LiveWindow } from './liveUsers.window';

/**
 * Registrations, counted ONCE per account: each account has exactly one
 * sign-up platform (user.signup.ts), so the platform rows add up to the total
 * and nobody is counted under Android and iOS at once. Accounts from before
 * the platform was recorded, and not yet backfilled, are UNKNOWN.
 *
 * One aggregate, grouped by place and platform, feeds the totals, the platform
 * split and the location table alike — the same numbers cannot disagree.
 */

export const LIVE_SIGNUP_PLATFORMS = ['ANDROID', 'IOS', 'MWEB', 'OTHER', 'UNKNOWN'] as const;
export type LiveSignupPlatform = (typeof LIVE_SIGNUP_PLATFORMS)[number];

export interface RegistrationCell {
  /** Location id, or '' for members with no city. */
  place: string;
  platform: LiveSignupPlatform;
  total: number;
  in_range: number;
  previous: number;
  today: number;
}

const createdAt = '$metadata.created_at';
const between = (from: Date | null, to: Date | null) => {
  const parts: unknown[] = [];
  if (from) parts.push({ $gte: [createdAt, from] });
  if (to) parts.push({ $lt: [createdAt, to] });
  return parts.length === 0 ? true : { $and: parts };
};
const countIf = (condition: unknown) => ({ $sum: { $cond: [condition, 1, 0] } });

export async function registrationCells(match: Record<string, unknown>, window: LiveWindow): Promise<RegistrationCell[]> {
  const rows = await UserModel.aggregate<{
    _id: { place: unknown; platform: string | null };
    total: number;
    in_range: number;
    previous: number;
    today: number;
  }>([
    { $match: match },
    {
      $group: {
        _id: { place: '$profile.selected_location_id', platform: '$signup.platform' },
        total: { $sum: 1 },
        in_range: countIf(between(window.start, null)),
        previous: window.previousStart ? countIf(between(window.previousStart, window.previousEnd)) : { $sum: 0 },
        today: countIf(between(window.todayStart, null)),
      },
    },
  ]);
  return rows.map((row) => ({
    place: row._id.place ? String(row._id.place) : '',
    platform: (LIVE_SIGNUP_PLATFORMS as readonly string[]).includes(row._id.platform ?? '')
      ? (row._id.platform as LiveSignupPlatform)
      : 'UNKNOWN',
    total: row.total,
    in_range: row.in_range,
    previous: row.previous,
    today: row.today,
  }));
}

/** The cells a platform filter keeps (all of them without one). */
export const cellsFor = (cells: readonly RegistrationCell[], platform: LivePlatformFilter | null | undefined) =>
  platform ? cells.filter((cell) => cell.platform === platform) : [...cells];

export interface RegistrationTotals {
  total: number;
  in_range: number;
  previous: number;
  today: number;
}

export function sumCells(cells: readonly RegistrationCell[]): RegistrationTotals {
  return cells.reduce(
    (acc, cell) => ({
      total: acc.total + cell.total,
      in_range: acc.in_range + cell.in_range,
      previous: acc.previous + cell.previous,
      today: acc.today + cell.today,
    }),
    { total: 0, in_range: 0, previous: 0, today: 0 }
  );
}

const UNIT = { HOUR: 'hour', DAY: 'day', MONTH: 'month' } as const;

export interface GrowthPoint {
  at: string;
  new_users: number;
  cumulative: number;
}

/**
 * New registrations per hour, day or month across the period, cut on the
 * admin's zone, with the running total of registered members at each step —
 * the "user count growth" line. `baseline` is everyone registered before the
 * period starts (0 for all time). Empty buckets are kept, so the line never
 * skips an hour in which nobody signed up.
 */
export async function growthSeries(
  match: Record<string, unknown>,
  window: LiveWindow,
  baseline: number
): Promise<GrowthPoint[]> {
  const unit = UNIT[window.granularity];
  const periodMatch = window.start ? { ...match, 'metadata.created_at': { $gte: window.start } } : match;
  const rows = await UserModel.aggregate<{ _id: Date; n: number }>([
    { $match: periodMatch },
    { $group: { _id: { $dateTrunc: { date: createdAt, unit, timezone: window.zone } }, n: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);
  const counts = new Map(rows.filter((row) => row._id instanceof Date).map((row) => [row._id.getTime(), row.n]));
  const first = window.start ?? rows.find((row) => row._id instanceof Date)?._id ?? null;
  if (!first) return [];
  const buckets = bucketStarts(first, window);
  let running = baseline;
  return buckets.map((bucket) => {
    const n = counts.get(bucket.getTime()) ?? 0;
    running += n;
    return { at: bucket.toISOString(), new_users: n, cumulative: running };
  });
}

/** A bucket's start on the zone's wall clock: the hour, the day or the 1st of the month. */
function truncate(wall: Date, granularity: LiveWindow['granularity']): Date {
  const out = new Date(wall.getTime());
  out.setMinutes(0, 0, 0);
  if (granularity !== 'HOUR') out.setHours(0);
  if (granularity === 'MONTH') out.setDate(1);
  return out;
}

function step(wall: Date, granularity: LiveWindow['granularity']): Date {
  const out = new Date(wall.getTime());
  if (granularity === 'HOUR') out.setHours(out.getHours() + 1);
  else if (granularity === 'DAY') out.setDate(out.getDate() + 1);
  else out.setMonth(out.getMonth() + 1);
  return out;
}

/**
 * Every bucket start from the one holding `first` to the one holding now, as
 * instants — the same instants `$dateTrunc` returns for the zone, so a stored
 * count lands on its bucket. Stepped on the zone's wall clock, which keeps
 * half-hour zones (Asia/Kolkata) and month lengths right.
 */
export function bucketStarts(first: Date, window: Pick<LiveWindow, 'granularity' | 'zone' | 'now'>): Date[] {
  const out: Date[] = [];
  const end = window.now.getTime();
  let wall = truncate(toZonedTime(first, window.zone), window.granularity);
  for (let at = fromZonedTime(wall, window.zone); at.getTime() <= end; at = fromZonedTime(wall, window.zone)) {
    out.push(at);
    wall = step(wall, window.granularity);
  }
  return out;
}
