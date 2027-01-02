/** The orders a pod list can be read in, shared by mWeb and the app. */
export type PodSortBy = 'DATE_ASC' | 'DATE_DESC' | 'PRICE_ASC' | 'PRICE_DESC';

export interface SortablePod {
  pod_date_time?: string | null;
  pod_amount?: number | string | null;
}

const startsAt = (pod: SortablePod) => new Date(pod.pod_date_time || 0).getTime();
const price = (pod: SortablePod) => Number(pod.pod_amount) || 0;

/** Comparator for `Array.prototype.sort`; equal pods keep their order. */
export function comparePods(a: SortablePod, b: SortablePod, sort: PodSortBy): number {
  switch (sort) {
    case 'DATE_DESC':
      return startsAt(b) - startsAt(a);
    case 'PRICE_ASC':
      return price(a) - price(b);
    case 'PRICE_DESC':
      return price(b) - price(a);
    default:
      return startsAt(a) - startsAt(b);
  }
}
