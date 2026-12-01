import { podBookingClosed, podLiveEnd } from '@modules/pods/pod/pod.lifecycle';

/**
 * What a pod's details page shows, and what can still be done on it. Pure
 * functions over what the page itself reads, so every rule is testable on its
 * own and the tool around them only fetches.
 *
 * One flag decides the whole page, the one mWeb and the app use: the pod is
 * over (PREVIOUS), not merely started. From then on it reads as a record — how
 * many joined, what was on offer, a closed chat — and no stock, deposit or free
 * seat is told, because none of it can be had any more.
 *
 * The apps hold the same rules in @duncit/utils (`podPhase`, `podRentalList`,
 * `rentalClosedKey`, `chatPreviewAction`), which the server cannot import.
 */

export type PodPagePhase = 'UPCOMING' | 'ONGOING' | 'PREVIOUS';

/** The words both apps show. pod-page.state.unit.test.ts holds them equal to the apps' own copy. */
export const POD_PAGE_TEXT = {
  shop: 'Pod Shop',
  rent: 'Pod Rent',
  whatWasOnOffer: 'What was on offer',
  joinedStat: 'Joined',
  joinedOfCapacity: '{count} of {total}',
  closedCutoff: 'Renting closed {hours} hours before the pod starts',
  closedAtStart: 'Renting closes when the pod starts',
  closedDisabled: 'Renting is not available right now',
  podChatLocked: 'Book a spot to join the pod chat.',
  podChatEnded: 'Chat closed when the pod ended',
} as const;

export interface PodPageProduct {
  product_id: string;
  product_name: string;
  unit_cost: number;
  available_count: number;
}

export interface PodPagePod {
  id: string;
  pod_id: string;
  club_slug: string;
  pod_title: string;
  pod_type: string;
  pod_amount: number;
  pod_date_time: string;
  pod_end_date_time: string | null;
  completed_at: string | null;
  no_of_spots: number;
  seats_taken: number;
  products_enabled: boolean;
  product_requests: readonly PodPageProduct[];
}

export interface PodPageRentalItem {
  id: string;
  name: string;
  unit: string;
  rate: number;
  deposit: number;
  available: number;
  per_guest_limit: number;
}

export interface PodPageRentals {
  open: boolean;
  closed_reason: string | null;
  hours: number;
  currency_symbol: string;
  items: readonly PodPageRentalItem[];
}

export interface PodPageChat {
  total_count: number;
  is_member: boolean;
  closed: boolean;
}

/** UPCOMING before the start, ONGOING up to and including the end, PREVIOUS after it. */
export function podPagePhase(pod: Pick<PodPagePod, 'pod_date_time' | 'pod_end_date_time'>, now: number): PodPagePhase {
  const end = podLiveEnd(pod);
  if (!end || now < new Date(pod.pod_date_time).getTime()) return 'UPCOMING';
  return now <= end.getTime() ? 'ONGOING' : 'PREVIOUS';
}

/** Whether the pod's time still lets it be booked. Seats, and a booking already held, are checked at checkout. */
export function podPageBookingOpen(pod: PodPagePod, now: number): boolean {
  const completedAt = pod.completed_at ? new Date(pod.completed_at) : null;
  return !podBookingClosed({ ...pod, completed_at: completedAt }, now);
}

/** A live pod: who is in and what is left. One that is over: one stat, out of the capacity when it had one. */
export function podPageStats(pod: Pick<PodPagePod, 'no_of_spots' | 'seats_taken'>, isExpired: boolean) {
  const joined = pod.seats_taken;
  const spotsLeft = pod.no_of_spots > 0 ? Math.max(pod.no_of_spots - joined, 0) : null;
  if (!isExpired) return { people_in: joined, spots_left: spotsLeft };
  const capacity = spotsLeft === null ? null : joined + spotsLeft;
  const value =
    capacity === null
      ? String(joined)
      : POD_PAGE_TEXT.joinedOfCapacity.replace('{count}', String(joined)).replace('{total}', String(capacity));
  return { joined, capacity, text: `${POD_PAGE_TEXT.joinedStat} — ${value}` };
}

/** The pod's shop, or null when it has none: products with their price, and stock only while it can be bought. */
export function podPageShop(pod: Pick<PodPagePod, 'products_enabled' | 'product_requests'>, isExpired: boolean, productsOn: boolean) {
  const products = productsOn ? pod.product_requests.filter((product) => product.product_name) : [];
  if (products.length === 0) return null;
  return {
    heading: isExpired ? POD_PAGE_TEXT.whatWasOnOffer : POD_PAGE_TEXT.shop,
    open: !isExpired && pod.products_enabled,
    products: products.map((product) => ({
      product_id: product.product_id,
      name: product.product_name,
      price: product.unit_cost,
      ...(isExpired ? {} : { available: product.available_count }),
    })),
  };
}

/** The sentence that says why renting is closed, or null when there is nothing to say. */
export function podPageRentNote(rentals: Pick<PodPageRentals, 'open' | 'closed_reason'>, cutoffHours: number, isExpired: boolean): string | null {
  if (rentals.open) return null;
  if (rentals.closed_reason === 'CUTOFF') {
    return cutoffHours > 0 ? POD_PAGE_TEXT.closedCutoff.replace('{hours}', String(cutoffHours)) : POD_PAGE_TEXT.closedAtStart;
  }
  // "Not available right now" speaks of a pod that is still to come.
  return isExpired ? null : POD_PAGE_TEXT.closedDisabled;
}

/** What the pod's venue rents out, or null when it rents nothing for this pod. */
export function podPageRent(rentals: PodPageRentals, cutoffHours: number, isExpired: boolean) {
  if (rentals.items.length === 0) return null;
  return {
    heading: isExpired ? POD_PAGE_TEXT.whatWasOnOffer : POD_PAGE_TEXT.rent,
    open: !isExpired && rentals.open,
    note: podPageRentNote(rentals, cutoffHours, isExpired),
    ...(isExpired ? {} : { pod_hours: rentals.hours }),
    items: rentals.items.map((item) => ({
      item_id: item.id,
      name: item.name,
      rate: item.rate,
      unit: item.unit,
      ...(isExpired ? {} : { available: item.available, deposit: item.deposit, per_guest_limit: item.per_guest_limit }),
    })),
  };
}

/** OPEN for a member; a visitor books a spot first, and after the end there is none left to book. */
export function podPageChat(chat: PodPageChat, isExpired: boolean) {
  const facts = { messages: chat.total_count, closed: chat.closed };
  if (chat.is_member) return { action: 'OPEN', note: null, ...facts };
  if (isExpired) return { action: 'POD_ENDED', note: POD_PAGE_TEXT.podChatEnded, ...facts };
  return { action: 'BOOK_POD', note: POD_PAGE_TEXT.podChatLocked, ...facts };
}
