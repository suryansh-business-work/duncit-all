import { subDays } from 'date-fns';
import type { DashboardDay } from './queries';

/**
 * Every day of the window, oldest first, with zeros for the quiet days — the
 * server only returns days that had activity, and a chart that skips a quiet
 * day draws a busy week as a smooth one.
 *
 * `dayKey` must cut days in the zone the server buckets by (the admin's
 * configured one), which the shared date formatter's `dayKey` does.
 */
export function fillDayPoints(
  points: readonly DashboardDay[],
  days: number,
  today: Date,
  dayKey: (date: Date) => string,
): DashboardDay[] {
  const byDate = new Map(points.map((point) => [point.date, point]));
  const filled: DashboardDay[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = dayKey(subDays(today, offset));
    const point = byDate.get(date);
    filled.push({ date, uploads: point?.uploads ?? 0, deletes: point?.deletes ?? 0, bytes: point?.bytes ?? 0 });
  }
  return filled;
}
