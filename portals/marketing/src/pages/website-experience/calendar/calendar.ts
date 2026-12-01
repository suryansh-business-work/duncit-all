import type { WebsiteExperienceCalendarEntry } from '@duncit/gql-types';

type Entry = WebsiteExperienceCalendarEntry;

/** The calendar day of a moment, in the zone the console reads in. */
type DayKey = (moment: string) => string;

/** Whether an entry shows on a day. One without an end runs on. An end at midnight is the day before's. */
export function runsOn(entry: Pick<Entry, 'starts_at' | 'ends_at'>, day: string, dayKey: DayKey): boolean {
  if (dayKey(entry.starts_at) > day) return false;
  if (!entry.ends_at) return true;
  const lastMoment = new Date(new Date(entry.ends_at).getTime() - 1).toISOString();
  return dayKey(lastMoment) >= day;
}

/** Every day of the grid with what shows on it, the earliest first. */
export function entriesByDay(entries: readonly Entry[], days: readonly string[], dayKey: DayKey): Record<string, Entry[]> {
  const inOrder = [...entries].sort((one, other) => one.starts_at.localeCompare(other.starts_at) || one.name.localeCompare(other.name));
  return Object.fromEntries(days.map((day) => [day, inOrder.filter((entry) => runsOn(entry, day, dayKey))]));
}

/** An occasion is there once for each time it repeats. */
export const entryKey = ({ id, starts_at }: Pick<Entry, 'id' | 'starts_at'>): string => `${id}:${starts_at}`;
