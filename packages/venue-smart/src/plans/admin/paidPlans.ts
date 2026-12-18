/** The plans that cost money, cheapest first. */
export const PAID_PLANS = ['BASIC', 'SMART', 'AI_SMART_PLUS'] as const;
export type PaidPlan = (typeof PAID_PLANS)[number];
