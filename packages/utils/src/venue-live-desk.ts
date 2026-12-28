import { VENUE_SMART_FLAGS, type VenueSmartFlagKey } from './venue-smart-flags';

/** The flags that open Live Desk: it shows while any of its parts has its flag on. */
export const LIVE_DESK_FLAGS: readonly VenueSmartFlagKey[] = [
  VENUE_SMART_FLAGS.FOOTFALL,
  VENUE_SMART_FLAGS.TABLES,
  VENUE_SMART_FLAGS.REPORTS,
  VENUE_SMART_FLAGS.KITCHEN_ORDERS,
  VENUE_SMART_FLAGS.PHONE_CAMERAS,
  VENUE_SMART_FLAGS.NETWORK_CAMERAS,
];

/** True while Live Desk has at least one part to show. */
export const liveDeskOn = (isOn: (flag: VenueSmartFlagKey) => boolean): boolean => LIVE_DESK_FLAGS.some((flag) => isOn(flag));

/** How often the figures, the floor and the sales are read again while Live Desk is open; waiting orders follow the kitchen board's own pace. */
export const LIVE_DESK_REFRESH_MS = 30_000;

/** How many waiting orders the desk lists; the count above them is every one. */
export const LIVE_DESK_ORDERS_SHOWN = 5;

const WAITING: ReadonlySet<string> = new Set(['NEW', 'PREPARING']);

/** The orders not made yet, the longest wait first. */
export const liveDeskWaitingOrders = <T extends { status: string; age_seconds: number }>(cards: readonly T[]): T[] =>
  cards.filter((card) => WAITING.has(card.status)).sort((a, b) => b.age_seconds - a.age_seconds);

const SECONDS_PER_MINUTE = 60;

/** How long an order has waited, in whole minutes: a new one reads as 1, never 0. */
export const liveDeskWaitedMinutes = (ageSeconds: number): number => Math.max(1, Math.ceil(ageSeconds / SECONDS_PER_MINUTE));

/** The ways guests paid today that took any money, each with its share of the total in whole percent. */
export const liveDeskPaidMethods = <T extends { paise: number }>(sales: { total_paise: number; by_method: readonly T[] }): (T & { percent: number })[] =>
  sales.by_method.filter((row) => row.paise > 0).map((row) => ({ ...row, percent: Math.round((row.paise / sales.total_paise) * 100) }));
