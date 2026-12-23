/**
 * The yearly plans a venue can be on, as every surface lists them: the pricing
 * page on duncit.com, the Venues and Onboarding portals, the Partners console,
 * mWeb and the native apps.
 *
 * Prices, GST and what is live come from the server's `venuePlans`; this is the
 * one list of WHAT each plan gives, in display order, so no two pages can
 * promise different things. Each row's words are `venuePlans.features.<key>`.
 * Framework-free.
 */
import { formatINR } from './format-money';
import { VENUE_SMART_FLAGS, type VenueSmartFlagKey } from './venue-smart-flags';

/** Free first; each plan holds everything the one before it holds. Mirrors `VenuePlanKey`. */
export const VENUE_PLAN_KEYS = ['FREE', 'BASIC', 'SMART', 'AI_SMART_PLUS'] as const;
export type VenuePlanKey = (typeof VENUE_PLAN_KEYS)[number];

/** The pricing page on duncit.com; the Venue Kit's old addresses lead here. */
export const VENUE_PLANS_PATH = '/solutions/plans';

/** One plan as `venuePlans` returns it. Money in paise. */
export interface VenuePlanOffer {
  plan: VenuePlanKey;
  annual_price_paise: number;
  gst_pct: number;
  live_features: string[];
  on_sale: boolean;
}

/**
 * What a page shows when the API cannot be reached: the launch prices the
 * server starts with, and nothing claimed to be live or for sale.
 */
export const VENUE_PLAN_FALLBACK: readonly VenuePlanOffer[] = (
  [
    ['FREE', 0],
    ['BASIC', 499_900],
    ['SMART', 999_900],
    ['AI_SMART_PLUS', 1_999_900],
  ] as const
).map(([plan, annual_price_paise]) => ({ plan, annual_price_paise, gst_pct: 0, live_features: [], on_sale: plan === 'FREE' }));

export type VenuePlanGroupKey = 'studio' | 'food' | 'tables' | 'counter' | 'kit' | 'cameras' | 'reviews' | 'ai';

export interface VenuePlanFeature {
  /** `venuePlans.features.<key>.title` and `.text`. */
  key: string;
  /** The cheapest plan that has it. */
  from: VenuePlanKey;
  /** The switch it waits for; none for what works at every venue already. */
  flag?: VenueSmartFlagKey;
}

export interface VenuePlanGroup {
  /** `venuePlans.groups.<key>`. */
  key: VenuePlanGroupKey;
  features: readonly VenuePlanFeature[];
}

const free = (key: string): VenuePlanFeature => ({ key, from: 'FREE' });
const paid = (key: string, from: VenuePlanKey, flag?: VenueSmartFlagKey): VenuePlanFeature => ({ key, from, flag });

/** Every row of the pricing table, grouped and in order. */
export const VENUE_PLAN_GROUPS: readonly VenuePlanGroup[] = [
  {
    key: 'studio',
    features: [free('venueProfile'), free('pods'), free('calendar'), free('banners'), free('rentedItems'), free('earnings')],
  },
  { key: 'food', features: [free('foodMenu'), free('qrOrders'), free('coupons'), free('kitchenScreen')] },
  {
    key: 'tables',
    features: [
      paid('tables', 'BASIC', VENUE_SMART_FLAGS.TABLES),
      paid('tableQr', 'BASIC', VENUE_SMART_FLAGS.TABLE_QR),
      paid('callStaff', 'BASIC', VENUE_SMART_FLAGS.STAFF_TASKS),
      paid('staffTasks', 'BASIC', VENUE_SMART_FLAGS.STAFF_TASKS),
    ],
  },
  {
    key: 'counter',
    features: [
      paid('pos', 'SMART', VENUE_SMART_FLAGS.POS),
      paid('posWeb', 'SMART', VENUE_SMART_FLAGS.POS),
      paid('posUpi', 'SMART', VENUE_SMART_FLAGS.POS_UPI),
      paid('posCard', 'SMART', VENUE_SMART_FLAGS.POS_CARD),
      paid('posDiscounts', 'SMART', VENUE_SMART_FLAGS.POS_DISCOUNTS),
      paid('posRefunds', 'SMART', VENUE_SMART_FLAGS.POS_REFUNDS),
      paid('posOffline', 'SMART', VENUE_SMART_FLAGS.POS_OFFLINE),
      paid('kitchenOrders', 'SMART', VENUE_SMART_FLAGS.KITCHEN_ORDERS),
      paid('devices', 'SMART', VENUE_SMART_FLAGS.DEVICES),
      paid('reports', 'SMART', VENUE_SMART_FLAGS.REPORTS),
    ],
  },
  { key: 'kit', features: [paid('tableLabels', 'SMART'), paid('counterStandee', 'SMART'), paid('giftCards', 'SMART')] },
  {
    key: 'cameras',
    features: [
      paid('phoneCameras', 'AI_SMART_PLUS', VENUE_SMART_FLAGS.PHONE_CAMERAS),
      paid('networkCameras', 'AI_SMART_PLUS', VENUE_SMART_FLAGS.NETWORK_CAMERAS),
      paid('footfall', 'AI_SMART_PLUS', VENUE_SMART_FLAGS.FOOTFALL),
      paid('tableMonitoring', 'AI_SMART_PLUS', VENUE_SMART_FLAGS.TABLE_MONITORING),
    ],
  },
  {
    key: 'reviews',
    features: [
      paid('reviewQr', 'AI_SMART_PLUS', VENUE_SMART_FLAGS.REPUTATION),
      paid('googleProfile', 'AI_SMART_PLUS', VENUE_SMART_FLAGS.REPUTATION),
      paid('feedbackInsights', 'AI_SMART_PLUS', VENUE_SMART_FLAGS.REPUTATION),
      paid('complaints', 'AI_SMART_PLUS', VENUE_SMART_FLAGS.REPUTATION),
      paid('aiReplies', 'AI_SMART_PLUS', VENUE_SMART_FLAGS.REPUTATION_AI),
    ],
  },
  // The owner's own Claude or ChatGPT on the Venue Studio MCP connector. Hosts, club admins and brands get theirs free.
  { key: 'ai', features: [paid('mcp', 'AI_SMART_PLUS', VENUE_SMART_FLAGS.MCP)] },
];

export const venuePlanRank = (plan: VenuePlanKey): number => VENUE_PLAN_KEYS.indexOf(plan);

/** Whether a plan has a row of the table. */
export const planHasFeature = (plan: VenuePlanKey, feature: Readonly<VenuePlanFeature>): boolean =>
  venuePlanRank(plan) >= venuePlanRank(feature.from);

/** The rows a plan adds to the one below it: what its card lists. */
export const planOwnFeatures = (plan: VenuePlanKey): VenuePlanFeature[] =>
  VENUE_PLAN_GROUPS.flatMap((group) => group.features.filter((feature) => feature.from === plan));

/** The cheapest plan that has a switched feature; null when no plan sells it. */
export const planForFlag = (flag: string): VenuePlanKey | null =>
  VENUE_PLAN_GROUPS.flatMap((group) => group.features).find((feature) => feature.flag === flag)?.from ?? null;

/** The server's refusal of a feature the venue's plan does not have. */
export const VENUE_PLAN_REQUIRED = 'VENUE_PLAN_REQUIRED';

/**
 * Whether a locked counter may still be opened to finish: its plan has ended,
 * and the money on its open bills and in its drawer is still the venue's to
 * settle. The server takes no new bill until the plan is paid for again.
 */
export const canFinishCounter = (held: Readonly<{ status: string; last_plan?: VenuePlanKey | null }>, flags: readonly VenueSmartFlagKey[]): boolean =>
  held.status === 'EXPIRED' && flags.includes(VENUE_SMART_FLAGS.POS) && venuePlanRank(held.last_plan ?? 'FREE') >= venuePlanRank('SMART');

/** Whether a row waits for Duncit to switch it on. */
export const isFeatureComingSoon = (feature: Readonly<VenuePlanFeature>, live: readonly string[]): boolean =>
  feature.flag !== undefined && !live.includes(feature.flag);

const isPlanKey = (value: unknown): value is VenuePlanKey => (VENUE_PLAN_KEYS as readonly unknown[]).includes(value);

/**
 * The price list in plan order, whatever the API answered: a plan it left out
 * or sent broken keeps its fallback row, so no page can print "₹NaN".
 */
export function resolveVenuePlans(raw: readonly Partial<VenuePlanOffer>[] | null | undefined): VenuePlanOffer[] {
  return VENUE_PLAN_FALLBACK.map((fallback) => {
    const sent = raw?.find((row) => isPlanKey(row.plan) && row.plan === fallback.plan);
    return sent && Number.isFinite(sent.annual_price_paise) ? { ...fallback, ...sent } : fallback;
  });
}

/** Whole rupees from paise, e.g. 999900 → "₹9,999". */
export const venuePlanRupees = (paise: number): string => formatINR(paise / 100);

/** What a venue may do with a plan from where it stands. `CURRENT` is also a renewal that is not open yet. */
export type VenuePlanChoice = 'CURRENT' | 'RENEW' | 'UPGRADE' | 'BUY' | 'INCLUDED' | 'COMING_SOON';

/** A running plan can be renewed in its last 60 days: the server's own rule, for the button. */
export const VENUE_PLAN_RENEW_DAYS = 60;

export interface HeldVenuePlan {
  plan: VenuePlanKey;
  days_left?: number | null;
}

/** Which button a plan's card shows a venue that holds `held`. The server has the last word when it is pressed. */
export function venuePlanChoice(offer: Readonly<Pick<VenuePlanOffer, 'plan' | 'on_sale'>>, held: Readonly<HeldVenuePlan>): VenuePlanChoice {
  const step = venuePlanRank(offer.plan) - venuePlanRank(held.plan);
  if (step < 0) return 'INCLUDED';
  if (step === 0) {
    const closing = typeof held.days_left === 'number' && held.days_left <= VENUE_PLAN_RENEW_DAYS;
    return closing && offer.on_sale ? 'RENEW' : 'CURRENT';
  }
  if (!offer.on_sale) return 'COMING_SOON';
  return held.plan === 'FREE' ? 'BUY' : 'UPGRADE';
}

/** Who may record a plan payment that came outside Razorpay: the server's own list for the Venues console. */
const PAYMENT_RECORDERS: ReadonlySet<string> = new Set(['SUPER_ADMIN', 'CITY_ADMIN', 'ZONAL_ADMIN', 'ONBOARDING_MANAGER']);

export const canRecordVenuePlanPayment = (roles: readonly string[] | null | undefined): boolean =>
  (roles ?? []).some((role) => PAYMENT_RECORDERS.has(role));

/** The counter POS on the web, opened on one venue: `origin` is the app that serves it. */
export const venuePosLink = (origin: string, venueId: string): string =>
  `${origin}/venues/smart/pos?venue=${encodeURIComponent(venueId)}`;
