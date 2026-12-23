import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';

/**
 * What a venue can buy: Free, or one of three yearly plans. Each plan holds
 * everything the one below it holds. A venue on no plan is on FREE, which
 * keeps every Venue Studio feature that was there before plans existed.
 */
export const VENUE_PLANS = ['FREE', 'BASIC', 'SMART', 'AI_SMART_PLUS'] as const;
export type VenuePlanKey = (typeof VENUE_PLANS)[number];

/** A plan as a refusal names it. The screens use `venuePlans.plans.*.name`. */
export const VENUE_PLAN_NAMES: Readonly<Record<VenuePlanKey, string>> = {
  FREE: 'Free',
  BASIC: 'Basic',
  SMART: 'Smart',
  AI_SMART_PLUS: 'AI Smart Plus',
};

export const PAID_VENUE_PLANS = ['BASIC', 'SMART', 'AI_SMART_PLUS'] as const;
export type PaidVenuePlanKey = (typeof PAID_VENUE_PLANS)[number];

/** What a fresh install charges a year, before GST, until a Super Admin changes it. */
export const VENUE_PLAN_DEFAULT_PRICES: Readonly<Record<PaidVenuePlanKey, number>> = {
  BASIC: 499_900,
  SMART: 999_900,
  AI_SMART_PLUS: 1_999_900,
};

/** The features each plan ADDS to the one below it, by the flag that switches the feature. */
const PLAN_ADDS: Readonly<Record<VenuePlanKey, readonly string[]>> = {
  FREE: [],
  BASIC: [VENUE_SMART_FLAG.TABLES, VENUE_SMART_FLAG.TABLE_QR, VENUE_SMART_FLAG.STAFF_TASKS],
  SMART: [
    VENUE_SMART_FLAG.POS,
    VENUE_SMART_FLAG.POS_UPI,
    VENUE_SMART_FLAG.POS_CARD,
    VENUE_SMART_FLAG.POS_DISCOUNTS,
    VENUE_SMART_FLAG.POS_REFUNDS,
    VENUE_SMART_FLAG.POS_OFFLINE,
    VENUE_SMART_FLAG.KITCHEN_ORDERS,
    VENUE_SMART_FLAG.DEVICES,
    VENUE_SMART_FLAG.REPORTS,
  ],
  AI_SMART_PLUS: [
    VENUE_SMART_FLAG.PHONE_CAMERAS,
    VENUE_SMART_FLAG.NETWORK_CAMERAS,
    VENUE_SMART_FLAG.FOOTFALL,
    VENUE_SMART_FLAG.TABLE_MONITORING,
    VENUE_SMART_FLAG.REPUTATION,
    VENUE_SMART_FLAG.REPUTATION_AI,
    VENUE_SMART_FLAG.MCP,
  ],
};

/** The features a plan has that the one below it lacks. */
export const planAdds = (plan: VenuePlanKey): readonly string[] => PLAN_ADDS[plan];

export const planRank = (plan: VenuePlanKey): number => VENUE_PLANS.indexOf(plan);

/** Every feature flag a plan covers, its own and those of the plans below. */
export const planFeatures = (plan: VenuePlanKey): string[] =>
  VENUE_PLANS.slice(0, planRank(plan) + 1).flatMap((each) => [...PLAN_ADDS[each]]);

/** The cheapest plan with a feature; null when no plan sells it. */
export const planForFeature = (flag: string): VenuePlanKey | null =>
  VENUE_PLANS.find((plan) => PLAN_ADDS[plan].includes(flag)) ?? null;

export const VENUE_PLAN_PAYMENT_METHODS = ['RAZORPAY', 'BANK_TRANSFER', 'UPI', 'CASH', 'CHEQUE'] as const;
export type VenuePlanPaymentMethod = (typeof VENUE_PLAN_PAYMENT_METHODS)[number];

/** Money a Duncit admin took in and records by hand. */
export const OFFLINE_PLAN_METHODS = ['BANK_TRANSFER', 'UPI', 'CASH', 'CHEQUE'] as const;

/** PAID: received and the plan runs. REVIEW: received, but the venue already holds a higher plan, so a person decides. */
export const VENUE_PLAN_PURCHASE_STATUSES = ['PENDING', 'PAID', 'REVIEW'] as const;
export type VenuePlanPurchaseStatus = (typeof VENUE_PLAN_PURCHASE_STATUSES)[number];

const DAY_MS = 24 * 60 * 60 * 1000;

/** A running plan can be renewed only this close to its end. */
export const RENEW_WINDOW_MS = 60 * DAY_MS;
/** A second tap on Pay this soon reopens the first checkout instead of making another. */
export const CHECKOUT_REUSE_MS = 30 * 60 * 1000;
/** Razorpay takes no order under one rupee. */
export const MIN_ONLINE_PAISE = 100;

export const PLAN_LOG = 'venue-plan';
export const PLAN_REQUIRED = 'VENUE_PLAN_REQUIRED';
