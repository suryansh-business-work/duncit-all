/**
 * The time limits on a complaint. The Consumer Protection (E-Commerce) Rules
 * allow 48 hours to acknowledge it with a copy and one month to redress it;
 * the IT Rules, 2021 give a platform fifteen days for complaints about content.
 */
export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

export const ACKNOWLEDGE_HOURS = 48;
/** Staff are warned this long before a complaint's limit runs out. */
export const DUE_WARNING_DAYS = 5;

export const acknowledgeDueAt = (createdAt: Date): Date => new Date(createdAt.getTime() + ACKNOWLEDGE_HOURS * HOUR_MS);
export const redressDueAt = (createdAt: Date, days: number): Date => new Date(createdAt.getTime() + days * DAY_MS);
