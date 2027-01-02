/**
 * How Pod History lays a member's bookings out (mWeb + native): the tabs over
 * the list, the next pod, the ones after it and then the past, month by month.
 */
import { isPodPast } from './pod-participation';

export const POD_HISTORY_TABS = ['ALL', 'UPCOMING', 'VISITED', 'BACKED_OUT'] as const;
export type PodHistoryTab = (typeof POD_HISTORY_TABS)[number];

export interface HistoryBooking {
  status: string;
  pod?: { pod_date_time?: string | null } | null;
}

const whenOf = (item: HistoryBooking) => item.pod?.pod_date_time ?? '';
const timeOf = (item: HistoryBooking) => Date.parse(whenOf(item)) || 0;

/** The tab a booking belongs under, besides "All". */
export function podHistoryBucket(
  item: HistoryBooking,
  now: Date = new Date()
): Exclude<PodHistoryTab, 'ALL'> {
  if (item.status !== 'JOINED') return 'BACKED_OUT';
  return isPodPast(item.pod?.pod_date_time, now) ? 'VISITED' : 'UPCOMING';
}

export const inPodHistoryTab = (item: HistoryBooking, tab: PodHistoryTab, now?: Date): boolean =>
  tab === 'ALL' || podHistoryBucket(item, now) === tab;

export function podHistoryTabCounts(
  items: readonly HistoryBooking[],
  now?: Date
): Record<PodHistoryTab, number> {
  const counts = { ALL: items.length, UPCOMING: 0, VISITED: 0, BACKED_OUT: 0 };
  for (const item of items) counts[podHistoryBucket(item, now)] += 1;
  return counts;
}

export interface PodHistoryMonth<T> {
  /** `year-month`, empty for bookings whose pod has no date. */
  key: string;
  /** A date inside the month, for its heading; empty when there is none. */
  date: string;
  items: T[];
}

export interface PodHistorySections<T> {
  next: T | null;
  upcoming: T[];
  months: PodHistoryMonth<T>[];
}

const monthKey = (iso: string) => {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? '' : `${at.getFullYear()}-${at.getMonth() + 1}`;
};

export function sectionPodHistory<T extends HistoryBooking>(
  items: readonly T[],
  now: Date = new Date()
): PodHistorySections<T> {
  // A booking with no date sorts last: there is nothing to count down to.
  const aheadAt = (item: T) => timeOf(item) || Number.MAX_SAFE_INTEGER;
  const ahead = items
    .filter((item) => podHistoryBucket(item, now) === 'UPCOMING')
    .sort((a, b) => aheadAt(a) - aheadAt(b));
  const behind = items
    .filter((item) => podHistoryBucket(item, now) !== 'UPCOMING')
    .sort((a, b) => timeOf(b) - timeOf(a));
  const months: PodHistoryMonth<T>[] = [];
  for (const item of behind) {
    const key = monthKey(whenOf(item));
    const last = months.at(-1);
    if (last?.key === key) last.items.push(item);
    else months.push({ key, date: key ? whenOf(item) : '', items: [item] });
  }
  const next = ahead.find((item) => timeOf(item) > 0) ?? null;
  return { next, upcoming: ahead.filter((item) => item !== next), months };
}

/** Whole calendar days from `now` to the pod; 0 is today. */
export function daysUntil(iso: string, now: Date = new Date()): number {
  const day = (at: Date) => Date.UTC(at.getFullYear(), at.getMonth(), at.getDate());
  return Math.round((day(new Date(iso)) - day(now)) / 86_400_000);
}
