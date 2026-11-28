import { dateOfDayKey, dayKeyOf } from '@duncit/utils';
import type { CalendarEvent } from './queries';

/**
 * Every day of `month` (YYYY-MM) that at least one event covers, as day keys.
 * A run of days that starts before the month or ends after it marks only the
 * days inside it; an event with an unreadable date marks nothing.
 */
export function eventDayKeys(events: readonly Pick<CalendarEvent, 'start_date' | 'end_date'>[], month: string): Set<string> {
  const keys = new Set<string>();
  for (const event of events) {
    const from = dateOfDayKey(event.start_date);
    const to = dateOfDayKey(event.end_date);
    if (!from || !to) continue;
    for (let day = from; day <= to; day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)) {
      const key = dayKeyOf(day);
      if (key.startsWith(`${month}-`)) keys.add(key);
    }
  }
  return keys;
}
