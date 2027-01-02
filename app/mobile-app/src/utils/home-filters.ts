/**
 * Pure home-feed filter helpers — the RN port of mWeb's price/date/sort logic in
 * `useHomeData`/`FilterBar`. Kept framework-free so the rules are unit-testable
 * and identical to the website (mWeb ↔ mobile parity, CLAUDE.md #27).
 */

import type { PodSortBy } from '@duncit/utils';

import { fallbackT } from '@/i18n/fallback';

export { comparePods } from '@duncit/utils';

export type PriceFilter = 'ALL' | 'FREE' | 'PAID';
export type DateFilter = 'ALL' | 'TODAY' | 'TOMORROW' | 'WEEK' | 'MONTH';
export type SortBy = PodSortBy;

export interface HomeFilters {
  price: PriceFilter;
  date: DateFilter;
  sort: SortBy;
}

export const DEFAULT_HOME_FILTERS: HomeFilters = {
  price: 'ALL',
  date: 'ALL',
  sort: 'DATE_ASC',
};

/** Selectable options (value + label) — shared by the filter sheet UI. */
export const PRICE_OPTIONS: readonly (readonly [PriceFilter, string])[] = [
  ['ALL', fallbackT('mweb.common.all')],
  ['FREE', fallbackT('mweb.createPod.free')],
  ['PAID', fallbackT('mweb.common.paid')],
];

export const DATE_OPTIONS: readonly (readonly [DateFilter, string])[] = [
  ['ALL', 'Any time'],
  ['TODAY', 'Today'],
  ['TOMORROW', 'Tomorrow'],
  ['WEEK', 'This Week'],
  ['MONTH', 'This Month'],
];

export const SORT_OPTIONS: readonly (readonly [SortBy, string])[] = [
  ['DATE_ASC', 'Date · Earliest first'],
  ['DATE_DESC', 'Date · Latest first'],
  ['PRICE_ASC', 'Price · Low to High'],
  ['PRICE_DESC', 'Price · High to Low'],
];

/** Count of non-default filters (category chip included) — drives the badge.
 * `defaultSort` is the order the screen opens in, which is not a filter. */
export function activeFilterCount(
  filters: HomeFilters,
  categoryId: string,
  defaultSort: SortBy = DEFAULT_HOME_FILTERS.sort,
): number {
  let count = 0;
  if (categoryId) count += 1;
  if (filters.price !== 'ALL') count += 1;
  if (filters.date !== 'ALL') count += 1;
  if (filters.sort !== defaultSort) count += 1;
  return count;
}

interface PricePod {
  pod_type?: string | null;
}

/** Price bucket match — mirrors mWeb's pod_type checks exactly. */
export function matchesPrice(pod: PricePod, price: PriceFilter): boolean {
  if (price === 'ALL') return true;
  return (pod.pod_type ?? '') === price;
}

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** Date-window match — Today/Tomorrow/Week/Month, relative to `now`. */
export function matchesDate(
  podDateTime: string | null | undefined,
  date: DateFilter,
  now: Date = new Date(),
): boolean {
  if (date === 'ALL') return true;
  if (!podDateTime) return false;
  const dt = new Date(podDateTime);
  const today0 = startOfDay(now);
  const tomorrow0 = new Date(today0);
  tomorrow0.setDate(today0.getDate() + 1);
  if (date === 'TODAY') return dt >= today0 && dt < tomorrow0;
  const dayAfter0 = new Date(today0);
  dayAfter0.setDate(today0.getDate() + 2);
  if (date === 'TOMORROW') return dt >= tomorrow0 && dt < dayAfter0;
  const weekEnd = new Date(today0);
  weekEnd.setDate(today0.getDate() + 7);
  if (date === 'WEEK') return dt >= today0 && dt < weekEnd;
  const monthEnd = new Date(today0);
  monthEnd.setMonth(today0.getMonth() + 1);
  return dt >= today0 && dt < monthEnd;
}
