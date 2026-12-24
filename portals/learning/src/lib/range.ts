import { differenceInCalendarDays, format, isValid, parseISO, subDays } from 'date-fns';

/** The calendar-day key every report and URL uses. */
export const DAY_KEY = 'yyyy-MM-dd';

/** How many days a manager's report opens on, and the longest range it may ask for. */
export const DEFAULT_REPORT_DAYS = 30;
export const MAX_REPORT_DAYS = 366;

/** True when `value` is a real day written as yyyy-MM-dd. */
export function isDayKey(value: string | null | undefined): value is string {
  if (!value) return false;
  const parsed = parseISO(value);
  return isValid(parsed) && format(parsed, DAY_KEY) === value;
}

/** The range a report opens on: the last month, ending today. */
export function defaultRange(today: string): { from: string; to: string } {
  return { from: format(subDays(parseISO(today), DEFAULT_REPORT_DAYS - 1), DAY_KEY), to: today };
}

/** Why a from/to pair cannot be asked for, or null when it can. */
export type RangeProblem = 'order' | 'tooLong' | null;

export function rangeProblem(from: string, to: string): RangeProblem {
  const span = differenceInCalendarDays(parseISO(to), parseISO(from));
  if (span < 0) return 'order';
  return span + 1 > MAX_REPORT_DAYS ? 'tooLong' : null;
}
