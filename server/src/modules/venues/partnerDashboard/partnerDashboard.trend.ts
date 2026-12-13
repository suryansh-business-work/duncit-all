import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { getAppTimeZone } from '@utils/app-time';

/**
 * The bars of a partner dashboard's earnings chart. A short range (up to
 * WEEKLY_MAX_DAYS — "Last month") is drawn week by week, so it is more than
 * one bar; anything longer ("Last 3 months", a financial year) month by month.
 *
 * Weeks run from the range's own first day; months are calendar months. Both
 * are cut in the admin's time zone (Admin > Settings), never the server's UTC
 * clock, so a pod at 1 April 02:00 in Kolkata lands in April. The first and
 * last bars are clipped to the range: every instant of [from, to] falls in
 * exactly one bar, which is what lets the bars add up to the section total.
 */

export type EarningUnit = 'WEEK' | 'MONTH';

export interface EarningBucket {
  /** First instant of the bar, inclusive. */
  start: Date;
  /** First instant after the bar. */
  end: Date;
  unit: EarningUnit;
}

/** Ranges up to this many days are drawn by week. */
export const WEEKLY_MAX_DAYS = 62;

/** The chart keeps the latest bars only; "All time" would otherwise draw years. */
export const MAX_BUCKETS = 36;

const DAY_MS = 86_400_000;

const dayOf = (instant: Date, zone: string): string => formatInTimeZone(instant, zone, 'yyyy-MM-dd');

const addDays = (day: string, days: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** The first day of the month after `day`'s month. */
const nextMonth = (day: string): string => {
  const date = new Date(Date.parse(`${day.slice(0, 7)}-01T00:00:00Z`));
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 10);
};

const midnight = (day: string, zone: string): Date => fromZonedTime(`${day}T00:00:00`, zone);

/** The bars that cover [from, to], oldest first. */
export function earningBuckets(from: Date, to: Date, zone = getAppTimeZone()): EarningBucket[] {
  const first = dayOf(from, zone);
  const last = dayOf(to, zone);
  const days = Math.round((Date.parse(`${last}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / DAY_MS) + 1;
  const unit: EarningUnit = days <= WEEKLY_MAX_DAYS ? 'WEEK' : 'MONTH';
  const step = unit === 'WEEK' ? (day: string) => addDays(day, 7) : nextMonth;
  const endOfRange = to.getTime() + 1;
  const buckets: EarningBucket[] = [];
  for (let day = first; day <= last; day = step(day)) {
    const start = new Date(Math.max(midnight(day, zone).getTime(), from.getTime()));
    const end = new Date(Math.min(midnight(step(day), zone).getTime(), endOfRange));
    buckets.push({ start, end, unit });
  }
  return buckets.slice(-MAX_BUCKETS);
}

/** The bar an instant falls in, or -1 when it is outside every bar. */
export function bucketIndex(buckets: readonly EarningBucket[], instant: Date | string | null | undefined): number {
  if (instant === null || instant === undefined) return -1;
  const time = new Date(instant).getTime();
  if (Number.isNaN(time)) return -1;
  return buckets.findIndex((bucket) => time >= bucket.start.getTime() && time < bucket.end.getTime());
}

/** One bar as the schema's PartnerEarningPoint returns it. */
export interface EarningPoint {
  start: string;
  unit: EarningUnit;
  earning: number;
  pods: number;
  orders: number;
}

/** What one item adds to its bar. `order` names the order it belongs to (brand sales), counted once per bar. */
export interface TrendItem {
  at: Date | string | null | undefined;
  earning: number;
  pods: number;
  order?: unknown;
}

const money = (value: number) => Math.round((Number(value) || 0) * 100) / 100;

/**
 * Sums `items` into the bars: each item lands in the bar of its date and adds
 * its amount (and one pod, when it is a pod; its order, once per bar, when it
 * is an order line). Items outside every bar are left out — they are outside
 * the range too.
 */
export function earningTrend<T>(
  buckets: readonly EarningBucket[],
  items: readonly T[],
  read: (item: T) => TrendItem,
): EarningPoint[] {
  const points = buckets.map((bucket) => ({
    start: bucket.start.toISOString(),
    unit: bucket.unit,
    earning: 0,
    pods: 0,
  }));
  const orders = buckets.map(() => new Set<string>());
  items.forEach((item) => {
    const { at, earning, pods, order } = read(item);
    const index = bucketIndex(buckets, at);
    if (index < 0) return;
    points[index].earning += earning;
    points[index].pods += pods;
    if (order !== undefined && order !== null) orders[index].add(String(order));
  });
  return points.map((point, index) => ({ ...point, earning: money(point.earning), orders: orders[index].size }));
}
