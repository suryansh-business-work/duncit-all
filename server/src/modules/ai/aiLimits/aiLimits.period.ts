import { addDays } from 'date-fns';
import { fromZonedTime } from 'date-fns-tz';
import { appFormat, getAppTimeZone } from '@utils/app-time';
import type { AiLimitPeriod } from './aiLimits.types';

/**
 * The period an allowance is counted in, always the calendar one in the admin's
 * time zone: "per month" starts again at local midnight on the 1st, not 30 days
 * after somebody's first call.
 */

const DAY = 'yyyy-MM-dd';

const PATTERNS: Readonly<Record<AiLimitPeriod, string>> = {
  DAY,
  // ISO week, so a week starts on Monday and belongs to one year only.
  WEEK: "RRRR-'W'II",
  MONTH: 'yyyy-MM',
};

/** The counter key of the period `now` falls in. */
export const periodKey = (period: AiLimitPeriod, now = new Date()): string => appFormat(now, PATTERNS[period]);

const midnight = (day: string): Date => fromZonedTime(`${day}T00:00:00`, getAppTimeZone());

/** Noon of a calendar day, the safe hour to count whole days from across a clock change. */
const noon = (day: string): Date => fromZonedTime(`${day}T12:00:00`, getAppTimeZone());

/** The calendar day `days` after the one `now` falls on. */
const dayPlus = (now: Date, days: number): string => appFormat(addDays(noon(appFormat(now, DAY)), days), DAY);

/** ISO day of the week: Monday 1 … Sunday 7. */
const weekday = (now: Date): number => Number(appFormat(now, 'i'));

/** The first day of the period `now` falls in, as `yyyy-MM-dd`. */
function firstDay(period: AiLimitPeriod, now: Date): string {
  if (period === 'DAY') return appFormat(now, DAY);
  if (period === 'WEEK') return dayPlus(now, 1 - weekday(now));
  return `${appFormat(now, 'yyyy-MM')}-01`;
}

/** The first day of the NEXT period, as `yyyy-MM-dd`. */
function nextFirstDay(period: AiLimitPeriod, now: Date): string {
  if (period === 'DAY') return dayPlus(now, 1);
  if (period === 'WEEK') return dayPlus(now, 8 - weekday(now));
  const year = Number(appFormat(now, 'yyyy'));
  const month = Number(appFormat(now, 'M'));
  return month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`;
}

/** When the period started. */
export const periodStart = (period: AiLimitPeriod, now = new Date()): Date => midnight(firstDay(period, now));

/** When every allowance starts again. */
export const periodEnd = (period: AiLimitPeriod, now = new Date()): Date => midnight(nextFirstDay(period, now));
