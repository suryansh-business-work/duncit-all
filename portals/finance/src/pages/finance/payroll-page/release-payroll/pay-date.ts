import { HR_PAYROLL_LIMITS, dateOfDayKey, dayKeyOf } from '@duncit/utils';

/** The days the calendar offers: `today` to the release limit ahead. None for a key that is not a day. */
export function payDateBounds(today: string): { minDate?: Date; maxDate?: Date } {
  const first = dateOfDayKey(today);
  if (!first) return {};
  const last = new Date(first.getFullYear(), first.getMonth(), first.getDate() + HR_PAYROLL_LIMITS.releaseAheadDays);
  return { minDate: first, maxDate: last };
}

/** A picked date as the `YYYY-MM-DD` key the server takes; '' for a cleared or half-typed date. */
export const dayKeyOfPicked = (date: Date | null): string => (date && Number.isFinite(date.getTime()) ? dayKeyOf(date) : '');
