import type { FoodOrderStatus } from '@modules/venues/venueFood/venueFoodOrder.model';

/**
 * A venue's staff order screens: one login per role, set by the owner, each
 * opening a full-screen live board of the venue's paid orders.
 *
 * This table is the authority on what each role's screen may see and do. The
 * clients carry the same one (@duncit/utils venue-kitchen.ts) only to decide
 * which buttons to draw — server/src imports no @duncit/* package, so the two
 * are kept in step by hand.
 */

export const VENUE_KITCHEN_ROLES = ['OWNER', 'MANAGER', 'CHEF', 'KITCHEN'] as const;
export type VenueKitchenRole = (typeof VENUE_KITCHEN_ROLES)[number];

export interface VenueKitchenPowers {
  seesMoney: boolean;
  seesPhone: boolean;
  seesToday: boolean;
  /** The statuses this role may move a paid order TO. */
  movesTo: readonly FoodOrderStatus[];
}

const ALL_STEPS: readonly FoodOrderStatus[] = ['ACCEPTED', 'PREPARING', 'READY', 'SERVED'];

/**
 * Nobody cancels or refunds from a screen. A screen is signed in with a
 * password several people share; sending a guest's money back stays with the
 * owner's own account in Venue Studio, where it is a GOVERN power.
 */
export const VENUE_KITCHEN_POWERS: Readonly<Record<VenueKitchenRole, VenueKitchenPowers>> = {
  OWNER: { seesMoney: true, seesPhone: true, seesToday: true, movesTo: ALL_STEPS },
  MANAGER: { seesMoney: true, seesPhone: true, seesToday: false, movesTo: ALL_STEPS },
  CHEF: { seesMoney: false, seesPhone: false, seesToday: false, movesTo: ['ACCEPTED', 'PREPARING', 'READY'] },
  KITCHEN: { seesMoney: false, seesPhone: false, seesToday: false, movesTo: [] },
};

/** The statuses a screen shows: every paid order still with the kitchen. */
export const KITCHEN_BOARD_STATUSES: readonly FoodOrderStatus[] = ['PLACED', 'ACCEPTED', 'PREPARING', 'READY'];

/** More than a kitchen has open at once — a cap so one read can never grow without bound. */
export const KITCHEN_BOARD_LIMIT = 100;

/** A TV is signed in once and left on: a month, after which it asks again. */
export const KITCHEN_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

/** The member password policy (`@duncit/forms` passwordPairFields), checked again here. */
export const KITCHEN_PASSWORD_MIN = 8;
export const KITCHEN_PASSWORD_MAX = 100;

/** The board's answer once a screen's sign-in has ended: expired, password changed, or login removed. */
export const KITCHEN_SESSION_ENDED = 'KITCHEN_SESSION_ENDED';

/**
 * A screen sign-in with the wrong e-mail or password. Not UNAUTHENTICATED: on
 * the Partners console that code means "this console session died" and sends a
 * signed-in owner's own session to be checked again.
 */
export const KITCHEN_SIGN_IN_REFUSED = 'KITCHEN_SIGN_IN_REFUSED';

export const KITCHEN_LOG = 'venue-kitchen';

export const isKitchenRole = (value: unknown): value is VenueKitchenRole =>
  typeof value === 'string' && (VENUE_KITCHEN_ROLES as readonly string[]).includes(value);
