import { bucketOfDay, type AnalyticsWindow } from '../entity/window';

/**
 * Time spent in the Duncit app — the pure arithmetic behind a member's "Time in
 * app" card (Admin > Users > Activity, Analytics > Product > User Analytics) and
 * the Analytics > Product > Time Spent page. The reads (product.timeSpent.ts)
 * hand these functions per-day rows; nothing here touches the database.
 *
 * A session's time is its foreground time (AppSession.foreground_ms); sessions
 * rolled up before that was counted fall back to their span. A session counts
 * on the calendar day (admin zone) it began.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
/** The member's card: daily bars for this many calendar days, today included. */
export const DAILY_DAYS = 30;
/** …and monthly bars for this many calendar months, this one included. */
export const MONTHLY_MONTHS = 12;
const WEEK_DAYS = 7;

/** One member's time on one calendar day, on one platform. */
export interface MemberDayRow {
  day: string;
  platform: string;
  ms: number;
  sessions: number;
}

export interface TimeShare {
  key: string;
  time_ms: number;
}

export interface MemberTimeDay {
  date: string;
  time_ms: number;
  sessions: number;
}

export interface MemberTimeMonth {
  month: string;
  time_ms: number;
  sessions: number;
  active_days: number;
}

export interface MemberAppTime {
  today_ms: number;
  last_7_days_ms: number;
  last_30_days_ms: number;
  this_month_ms: number;
  lifetime_ms: number;
  lifetime_sessions: number;
  lifetime_active_days: number;
  active_days_30: number;
  avg_per_active_day_ms: number | null;
  avg_session_ms: number | null;
  avg_per_active_day_lifetime_ms: number | null;
  avg_per_active_month_ms: number | null;
  first_day: string | null;
  daily: MemberTimeDay[];
  monthly: MemberTimeMonth[];
  platforms: TimeShare[];
}

/** `total ÷ count`, rounded to the millisecond; null when there is nothing to divide by. */
export const averageOf = (total: number, count: number): number | null => (count > 0 ? Math.round(total / count) : null);

/** The calendar day `offset` days from `dayKey` — pure calendar arithmetic, no zone or DST involved. */
export function shiftDay(dayKey: string, offset: number): string {
  return new Date(Date.parse(`${dayKey}T00:00:00.000Z`) + offset * DAY_MS).toISOString().slice(0, 10);
}

/** The first day of the month `offset` months from the month of `dayKey`. */
export function shiftMonth(dayKey: string, offset: number): string {
  const [year, month] = dayKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 10);
}

/** The `count` calendar days ending on `lastDay`, oldest first. */
export const daysEndingOn = (lastDay: string, count: number) =>
  Array.from({ length: count }, (_unused, index) => shiftDay(lastDay, index - count + 1));

/** The first days of the `count` months ending with the month of `lastDay`, oldest first. */
export const monthsEndingOn = (lastDay: string, count: number) =>
  Array.from({ length: count }, (_unused, index) => shiftMonth(lastDay, index - count + 1));

interface DayTotal {
  ms: number;
  sessions: number;
}

/** Platforms folded away: one total per day. */
function totalsByDay(rows: readonly MemberDayRow[]): Map<string, DayTotal> {
  const days = new Map<string, DayTotal>();
  for (const row of rows) {
    const day = days.get(row.day) ?? { ms: 0, sessions: 0 };
    day.ms += row.ms;
    day.sessions += row.sessions;
    days.set(row.day, day);
  }
  return days;
}

/** Time per platform, largest first; platforms with no time are left out. */
export function platformShares(rows: ReadonlyArray<{ platform: string; ms: number }>): TimeShare[] {
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(row.platform, (totals.get(row.platform) ?? 0) + row.ms);
  return [...totals]
    .filter(([, ms]) => ms > 0)
    .map(([key, ms]) => ({ key, time_ms: ms }))
    .sort((a, b) => b.time_ms - a.time_ms);
}

/** Sums of the days on or after `fromDay` (and on or before `toDay`). */
function since(days: ReadonlyMap<string, DayTotal>, fromDay: string, toDay: string) {
  let ms = 0;
  let sessions = 0;
  let active = 0;
  for (const [day, total] of days) {
    if (day < fromDay || day > toDay) continue;
    ms += total.ms;
    sessions += total.sessions;
    // A day is in the map only because a session began on it, so every one of them was a day the app was used.
    active += 1;
  }
  return { ms, sessions, active };
}

function monthlyOf(days: ReadonlyMap<string, DayTotal>, today: string): MemberTimeMonth[] {
  return monthsEndingOn(today, MONTHLY_MONTHS).map((month) => {
    const prefix = month.slice(0, 7);
    const own = [...days].filter(([day]) => day.startsWith(prefix));
    return {
      month,
      time_ms: own.reduce((sum, [, total]) => sum + total.ms, 0),
      sessions: own.reduce((sum, [, total]) => sum + total.sessions, 0),
      active_days: own.length,
    };
  });
}

/** A member's card from their per-day rows; `today` is the current calendar day in the admin zone. */
export function memberAppTime(rows: readonly MemberDayRow[], today: string): MemberAppTime {
  const days = totalsByDay(rows);
  const all = since(days, '', today);
  const last30 = since(days, shiftDay(today, 1 - DAILY_DAYS), today);
  const monthly = monthlyOf(days, today);
  const activeMonths = monthly.filter((month) => month.active_days > 0);
  const firstDay = [...days.keys()].sort((a, b) => a.localeCompare(b))[0] ?? null;
  return {
    today_ms: days.get(today)?.ms ?? 0,
    last_7_days_ms: since(days, shiftDay(today, 1 - WEEK_DAYS), today).ms,
    last_30_days_ms: last30.ms,
    this_month_ms: since(days, shiftMonth(today, 0), today).ms,
    lifetime_ms: all.ms,
    lifetime_sessions: all.sessions,
    lifetime_active_days: all.active,
    active_days_30: last30.active,
    avg_per_active_day_ms: averageOf(last30.ms, last30.active),
    avg_session_ms: averageOf(last30.ms, last30.sessions),
    avg_per_active_day_lifetime_ms: averageOf(all.ms, all.active),
    avg_per_active_month_ms: averageOf(
      activeMonths.reduce((sum, month) => sum + month.time_ms, 0),
      activeMonths.length
    ),
    first_day: firstDay,
    daily: daysEndingOn(today, DAILY_DAYS).map((date) => ({
      date,
      time_ms: days.get(date)?.ms ?? 0,
      sessions: days.get(date)?.sessions ?? 0,
    })),
    monthly,
    platforms: platformShares(rows),
  };
}

/* ------------------------------ every member ------------------------------ */

/** The band with no upper bound: a day of an hour or more. */
export const OPEN_BAND_KEY = 'over_60m';

/** How long members spent on a day they used the app — the bands of the distribution, upper bounds in ms. */
export const DAILY_BANDS: ReadonlyArray<{ key: string; below: number }> = [
  { key: 'under_1m', below: 60_000 },
  { key: 'from_1m_to_5m', below: 5 * 60_000 },
  { key: 'from_5m_to_15m', below: 15 * 60_000 },
  { key: 'from_15m_to_30m', below: 30 * 60_000 },
  { key: 'from_30m_to_60m', below: 60 * 60_000 },
  { key: OPEN_BAND_KEY, below: Number.POSITIVE_INFINITY },
];

/** The band a day's time falls in. */
export const bandOf = (ms: number) => DAILY_BANDS.find((band) => ms < band.below)?.key ?? OPEN_BAND_KEY;

/** Per calendar day: every member's time, and how many members used the app. */
export interface OverviewDayRow {
  day: string;
  ms: number;
  user_days: number;
}

export interface OverviewFacts {
  total_ms: number;
  sessions: number;
  active_users: number;
  user_months: number;
  days: readonly OverviewDayRow[];
  bands: ReadonlyArray<{ key: string; count: number }>;
  platforms: ReadonlyArray<{ platform: string; ms: number }>;
}

/** The Time Spent page from what one aggregation read, laid on the window's buckets. */
export function timeSpentOverview(facts: OverviewFacts, window: AnalyticsWindow) {
  const totals = new Map<string, { ms: number; userDays: number }>();
  for (const row of facts.days) {
    const bucket = bucketOfDay(row.day, window.granularity);
    const total = totals.get(bucket) ?? { ms: 0, userDays: 0 };
    total.ms += row.ms;
    total.userDays += row.user_days;
    totals.set(bucket, total);
  }
  const userDays = facts.days.reduce((sum, row) => sum + row.user_days, 0);
  const bandCounts = new Map(facts.bands.map((band) => [band.key, band.count]));
  return {
    total_time_ms: facts.total_ms,
    sessions: facts.sessions,
    active_users: facts.active_users,
    active_user_days: userDays,
    avg_per_user_ms: averageOf(facts.total_ms, facts.active_users),
    avg_daily_per_user_ms: averageOf(facts.total_ms, userDays),
    avg_monthly_per_user_ms: averageOf(facts.total_ms, facts.user_months),
    avg_session_ms: averageOf(facts.total_ms, facts.sessions),
    avg_days_active: facts.active_users > 0 ? Math.round((userDays / facts.active_users) * 10) / 10 : null,
    buckets: window.buckets,
    total_series: window.buckets.map((bucket) => totals.get(bucket)?.ms ?? 0),
    avg_daily_series: window.buckets.map((bucket) => {
      // A bucket exists only for days someone used the app, so it always has a member-day to divide by.
      const total = totals.get(bucket);
      return total ? Math.round(total.ms / total.userDays) : 0;
    }),
    daily_bands: DAILY_BANDS.map((band) => ({ key: band.key, count: bandCounts.get(band.key) ?? 0 })),
    platforms: platformShares(facts.platforms),
  };
}
