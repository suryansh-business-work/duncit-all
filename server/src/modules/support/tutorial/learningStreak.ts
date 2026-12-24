import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns';

/**
 * Study days. A day is a calendar day (yyyy-MM-dd) in the admin's time zone,
 * so these work on the day strings alone and never meet a time zone themselves.
 */
const DAY = 'yyyy-MM-dd';

const dayDate = (day: string) => parseISO(`${day}T12:00:00`);
export const shiftDay = (day: string, by: number): string => format(addDays(dayDate(day), by), DAY);
const between = (from: string, to: string) => differenceInCalendarDays(dayDate(to), dayDate(from));

/** Sorted, distinct. */
const sortedDays = (days: readonly string[]) => [...new Set(days)].sort();

/**
 * The run of consecutive study days that ends on `asOf` — or on the day before
 * it when `asOf` has none yet, so a streak is not lost to a day still in progress.
 */
export function currentStreak(days: readonly string[], asOf: string): number {
  const set = new Set(days);
  let cursor = set.has(asOf) ? asOf : shiftDay(asOf, -1);
  let length = 0;
  while (set.has(cursor)) {
    length += 1;
    cursor = shiftDay(cursor, -1);
  }
  return length;
}

/** The longest run of consecutive study days. */
export function longestStreak(days: readonly string[]): number {
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of sortedDays(days)) {
    run = previous !== null && between(previous, day) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  return longest;
}

/**
 * The most days in a row without study between two study days; 0 when every
 * day between the first and the last was a study day. With no study at all the
 * whole period is the gap.
 */
export function longestGap(days: readonly string[], periodLength: number): number {
  const sorted = sortedDays(days);
  if (sorted.length === 0) return periodLength;
  let gap = 0;
  for (let i = 1; i < sorted.length; i += 1) gap = Math.max(gap, between(sorted[i - 1], sorted[i]) - 1);
  return gap;
}
