/**
 * A venue's staff order screens — the links an owner hands out from Venue
 * Studio › Food Orders, one per role (Owner, Manager, Chef, Kitchen). Each link
 * opens its own sign-in, with an email and a password the owner set for that
 * role, and then a full-screen live board of the venue's paid orders, made to
 * be read from across a kitchen on a TV.
 *
 * One contract for the Partners console (where the screen itself lives), the
 * owner's setup card on the Partners console, mWeb and the native app.
 * Framework-free: documents travel as plain strings and every label is a
 * translation KEY.
 *
 * WHO MAY DO WHAT is decided by the server (venueKitchen.constants.ts carries
 * the same table); the copy here only decides what the screen offers, so a
 * button the server would refuse is never drawn.
 */

import { formatMoney } from './format-money';
import { FOOD_ORDER_FLOW, foodOrderErrorCode, type VenueFoodDiet, type VenueFoodOrderStatus } from './venue-food';
import type { FoodOwnerTranslate } from './venue-food-owner';

/** Mirrors the server enum VenueKitchenRole. */
export type VenueKitchenRole = 'OWNER' | 'MANAGER' | 'CHEF' | 'KITCHEN';

/** Every role, in the order the owner's card lists them. */
export const VENUE_KITCHEN_ROLES: readonly VenueKitchenRole[] = ['OWNER', 'MANAGER', 'CHEF', 'KITCHEN'];

/** What a role's screen shows and which steps it may take an order to. */
export interface VenueKitchenPowers {
  /** Line prices and order totals. */
  seesMoney: boolean;
  /** The guest's mobile number. */
  seesPhone: boolean;
  /** Today's orders and sales above the board. */
  seesToday: boolean;
  /** The statuses this role may move a paid order TO. Empty for a display-only screen. */
  movesTo: readonly VenueFoodOrderStatus[];
}

const ALL_STEPS: readonly VenueFoodOrderStatus[] = ['ACCEPTED', 'PREPARING', 'READY', 'SERVED'];

/**
 * Nobody cancels or refunds from a screen: a refund sends a guest's money back
 * and stays with the owner's own signed-in account in Venue Studio.
 */
export const VENUE_KITCHEN_POWERS: Readonly<Record<VenueKitchenRole, VenueKitchenPowers>> = {
  OWNER: { seesMoney: true, seesPhone: true, seesToday: true, movesTo: ALL_STEPS },
  MANAGER: { seesMoney: true, seesPhone: true, seesToday: false, movesTo: ALL_STEPS },
  CHEF: { seesMoney: false, seesPhone: false, seesToday: false, movesTo: ['ACCEPTED', 'PREPARING', 'READY'] },
  KITCHEN: { seesMoney: false, seesPhone: false, seesToday: false, movesTo: [] },
};

/** The board's columns: every paid order still with the kitchen. SERVED and CANCELLED leave the board. */
export const KITCHEN_BOARD_STATUSES: readonly VenueFoodOrderStatus[] = FOOD_ORDER_FLOW.filter(
  (status) => status !== 'SERVED',
);

/** How often an open screen asks again. Shorter than the owner's table: a kitchen waits on it. */
export const KITCHEN_BOARD_POLL_MS = 10_000;

/** Minutes an order may wait before its card turns amber, then red. */
export const KITCHEN_LATE_AFTER_MINUTES = 10;
export const KITCHEN_URGENT_AFTER_MINUTES = 20;

/** The error code the board answers once its sign-in has ended (password changed, login removed, expired). */
export const KITCHEN_SESSION_ENDED = 'KITCHEN_SESSION_ENDED';

// ---------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------

/** Where a role's screen lives on the Partners console. */
export const venueKitchenPath = (venueId: string, role: VenueKitchenRole): string =>
  `/kitchen/${encodeURIComponent(venueId)}/${role.toLowerCase()}`;

/** The role a link's last segment names, or null for anything else. */
export function venueKitchenRoleFromParam(param: string | null | undefined): VenueKitchenRole | null {
  const upper = (param ?? '').toUpperCase();
  return VENUE_KITCHEN_ROLES.find((role) => role === upper) ?? null;
}

/** Where a signed-in screen keeps its session on this device — one per venue and role. */
export const venueKitchenSessionKey = (venueId: string, role: VenueKitchenRole): string =>
  `duncit.kitchen.${venueId}.${role}`;

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------

/** One role's login as the owner's card reads it. The password never leaves the server. */
export interface VenueKitchenLogin {
  role: VenueKitchenRole;
  /** Empty until the owner sets this role's login. */
  email: string;
  configured: boolean;
  last_sign_in_at?: string | null;
}

/** What the sign-in screen shows before anybody signs in. */
export interface VenueKitchenScreen {
  venue_id: string;
  venue_name: string;
  role: VenueKitchenRole;
  /** False until the owner sets this role's login — the screen says so instead of a form. */
  ready: boolean;
}

export interface VenueKitchenSession {
  session: string;
  expires_at: string;
  venue_name: string;
  role: VenueKitchenRole;
}

export interface VenueKitchenOrderLine {
  name: string;
  diet: VenueFoodDiet;
  quantity: number;
  /** Null for a role that does not see money. */
  line_total?: number | null;
}

/** One paid order on a screen. Fields a role may not see come back null. */
export interface VenueKitchenOrder {
  id: string;
  order_no: string;
  status: VenueFoodOrderStatus;
  table_label: string;
  note: string;
  customer_name: string;
  customer_phone?: string | null;
  items: VenueKitchenOrderLine[];
  total?: number | null;
  currency_symbol: string;
  /** When the money arrived — what the wait is counted from. */
  paid_at?: string | null;
  created_at: string;
}

export interface VenueKitchenToday {
  orders: number;
  served: number;
  revenue: number;
  currency_symbol: string;
}

export interface VenueKitchenBoard {
  venue_name: string;
  role: VenueKitchenRole;
  /** The server's clock, so a TV whose own clock drifts still counts waits right. */
  server_time: string;
  orders: VenueKitchenOrder[];
  /** Null unless the role sees today's numbers. */
  today?: VenueKitchenToday | null;
}

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------

const LOGIN_FIELDS = 'role email configured last_sign_in_at';

const ORDER_FIELDS = `
  id
  order_no
  status
  table_label
  note
  customer_name
  customer_phone
  items { name diet quantity line_total }
  total
  currency_symbol
  paid_at
  created_at
`;

/** Owner: the four role logins of one venue. */
export const VENUE_KITCHEN_LOGINS_QUERY = /* GraphQL */ `
  query VenueKitchenLogins($venue_id: ID!) {
    venueKitchenLogins(venue_id: $venue_id) { ${LOGIN_FIELDS} }
  }
`;

/** Owner: set (or change) one role's email and password. Every screen of that role signs out. */
export const SET_VENUE_KITCHEN_LOGIN_MUTATION = /* GraphQL */ `
  mutation SetVenueKitchenLogin($input: SetVenueKitchenLoginInput!) {
    setVenueKitchenLogin(input: $input) { ${LOGIN_FIELDS} }
  }
`;

/** Owner: take one role's login away. Every screen of that role signs out. */
export const REMOVE_VENUE_KITCHEN_LOGIN_MUTATION = /* GraphQL */ `
  mutation RemoveVenueKitchenLogin($venue_id: ID!, $role: VenueKitchenRole!) {
    removeVenueKitchenLogin(venue_id: $venue_id, role: $role) { ${LOGIN_FIELDS} }
  }
`;

/** Public: the venue and role a screen link names, for its sign-in. */
export const VENUE_KITCHEN_SCREEN_QUERY = /* GraphQL */ `
  query VenueKitchenScreen($venue_id: ID!, $role: VenueKitchenRole!) {
    venueKitchenScreen(venue_id: $venue_id, role: $role) { venue_id venue_name role ready }
  }
`;

export const SIGN_IN_VENUE_KITCHEN_MUTATION = /* GraphQL */ `
  mutation SignInVenueKitchen($input: SignInVenueKitchenInput!) {
    signInVenueKitchen(input: $input) { session expires_at venue_name role }
  }
`;

export const VENUE_KITCHEN_BOARD_QUERY = /* GraphQL */ `
  query VenueKitchenBoard($session: String!) {
    venueKitchenBoard(session: $session) {
      venue_name
      role
      server_time
      orders { ${ORDER_FIELDS} }
      today { orders served revenue currency_symbol }
    }
  }
`;

export const MOVE_VENUE_KITCHEN_ORDER_MUTATION = /* GraphQL */ `
  mutation MoveVenueKitchenOrder($session: String!, $order_id: ID!, $status: VenueFoodOrderStatus!) {
    moveVenueKitchenOrder(session: $session, order_id: $order_id, status: $status) { ${ORDER_FIELDS} }
  }
`;

// ---------------------------------------------------------------------------
// Board
// ---------------------------------------------------------------------------

export interface KitchenBoardColumn {
  status: VenueFoodOrderStatus;
  /** Oldest first: the order waiting longest is the one to cook next. */
  orders: VenueKitchenOrder[];
}

const waitStart = (order: Pick<VenueKitchenOrder, 'paid_at' | 'created_at'>): number =>
  Date.parse(order.paid_at || order.created_at) || 0;

/** The board's orders split into its columns, every column present even when empty. */
export function kitchenBoardColumns(orders: readonly VenueKitchenOrder[]): KitchenBoardColumn[] {
  const sorted = [...orders].sort((a, b) => waitStart(a) - waitStart(b));
  return KITCHEN_BOARD_STATUSES.map((status) => ({
    status,
    orders: sorted.filter((order) => order.status === status),
  }));
}

/** Whole minutes since the order was paid, measured on `nowMs` (the server's clock where known). Never negative. */
export function kitchenWaitMinutes(order: Pick<VenueKitchenOrder, 'paid_at' | 'created_at'>, nowMs: number): number {
  return Math.max(0, Math.floor((nowMs - waitStart(order)) / 60_000));
}

export type KitchenUrgency = 'fresh' | 'late' | 'urgent';

export function kitchenUrgency(minutes: number): KitchenUrgency {
  if (minutes >= KITCHEN_URGENT_AFTER_MINUTES) return 'urgent';
  if (minutes >= KITCHEN_LATE_AFTER_MINUTES) return 'late';
  return 'fresh';
}

/**
 * The difference between the server's clock and this device's, in ms — add it
 * to `Date.now()` to read the server's time between polls.
 */
export const kitchenClockSkew = (serverTime: string, deviceNowMs: number): number =>
  (Date.parse(serverTime) || deviceNowMs) - deviceNowMs;

/** The one step this role's screen offers for an order, or null (display-only, or a step it may not take). */
export function kitchenNextStep(
  role: VenueKitchenRole,
  order: Pick<VenueKitchenOrder, 'status'>,
): VenueFoodOrderStatus | null {
  const index = FOOD_ORDER_FLOW.indexOf(order.status);
  const next = index >= 0 ? FOOD_ORDER_FLOW[index + 1] : undefined;
  return next && VENUE_KITCHEN_POWERS[role].movesTo.includes(next) ? next : null;
}

/** True when a board call failed because the screen's sign-in has ended. */
export const isKitchenSessionEnded = (error: unknown): boolean => foodOrderErrorCode(error) === KITCHEN_SESSION_ENDED;

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

// Every key written out once, as a literal: the translation gate reads source for them.
const ROLE_KEYS: Readonly<Record<VenueKitchenRole, string>> = {
  OWNER: 'venueFoodOwner.kitchen.role.OWNER',
  MANAGER: 'venueFoodOwner.kitchen.role.MANAGER',
  CHEF: 'venueFoodOwner.kitchen.role.CHEF',
  KITCHEN: 'venueFoodOwner.kitchen.role.KITCHEN',
};

const ROLE_HINT_KEYS: Readonly<Record<VenueKitchenRole, string>> = {
  OWNER: 'venueFoodOwner.kitchen.roleHint.OWNER',
  MANAGER: 'venueFoodOwner.kitchen.roleHint.MANAGER',
  CHEF: 'venueFoodOwner.kitchen.roleHint.CHEF',
  KITCHEN: 'venueFoodOwner.kitchen.roleHint.KITCHEN',
};

const COLUMN_KEYS: Readonly<Record<string, string>> = {
  PLACED: 'venueFoodOwner.board.column.PLACED',
  ACCEPTED: 'venueFoodOwner.board.column.ACCEPTED',
  PREPARING: 'venueFoodOwner.board.column.PREPARING',
  READY: 'venueFoodOwner.board.column.READY',
};

export const venueKitchenRoleLabel = (t: FoodOwnerTranslate, role: VenueKitchenRole): string => t(ROLE_KEYS[role]);

/** What the role's screen shows and lets staff do — read by the owner before handing the link out. */
export const venueKitchenRoleHint = (t: FoodOwnerTranslate, role: VenueKitchenRole): string =>
  t(ROLE_HINT_KEYS[role]);

/** A board column's heading — the kitchen's word for the status, not the guest's. */
export const kitchenColumnLabel = (t: FoodOwnerTranslate, status: VenueFoodOrderStatus): string => {
  const key: string | undefined = COLUMN_KEYS[status];
  return key ? t(key) : status;
};

/** "12 min" — how long the order has waited. */
export const kitchenWaitLabel = (t: FoodOwnerTranslate, minutes: number): string =>
  t('venueFoodOwner.board.waited', { vars: { minutes } });

/** "Table 4", or "Takeaway" for an order placed without a table. */
export const kitchenTableLabel = (t: FoodOwnerTranslate, order: Pick<VenueKitchenOrder, 'table_label'>): string =>
  order.table_label
    ? t('venueFoodOwner.board.table', { vars: { table: order.table_label } })
    : t('venueFoodOwner.board.noTable');

/** An amount in the board's currency; '' when the role does not see money. */
export const kitchenMoney = (amount: number | null | undefined, currencySymbol: string): string =>
  typeof amount === 'number' ? formatMoney(amount, { symbol: currencySymbol, decimals: 2 }) : '';

/** When the role last signed in, or that nobody has — `format` draws a date the surface's configured way. */
export function kitchenLastSignInText(
  t: FoodOwnerTranslate,
  login: Pick<VenueKitchenLogin, 'configured' | 'last_sign_in_at'>,
  format: (iso: string) => string,
): string {
  if (!login.configured) return t('venueFoodOwner.kitchen.notSet');
  return login.last_sign_in_at
    ? t('venueFoodOwner.kitchen.lastSignIn', { vars: { when: format(login.last_sign_in_at) } })
    : t('venueFoodOwner.kitchen.neverSignedIn');
}
