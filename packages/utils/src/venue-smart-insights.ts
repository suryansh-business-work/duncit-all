/**
 * Venue Smart's reports — visitors by hour and how the tables were used —
 * read the same way by the Venue Studio app and the Partners portal.
 * Framework-free.
 */

/** The longest range the server reads counts over (INSIGHT_RANGE_MAX_DAYS), in milliseconds. */
export const VENUE_INSIGHT_RANGE_MAX_MS = 92 * 86_400_000;

/** True when the server would refuse the range (ISO instants) as too long. */
export const isVenueInsightRangeTooLong = (range: Readonly<{ from: string; to: string }>): boolean =>
  Date.parse(range.to) - Date.parse(range.from) > VENUE_INSIGHT_RANGE_MAX_MS;

/** People in by hour of the day over the whole range, from the first busy hour to the last. */
export function venueFootfallHourlyBars(
  hourly: readonly Readonly<{ local_hour: number; in: number }>[],
): { hour: number; value: number }[] {
  const byHour = new Map<number, number>();
  for (const row of hourly) byHour.set(row.local_hour, (byHour.get(row.local_hour) ?? 0) + row.in);
  const busy = [...byHour.entries()].filter(([, value]) => value > 0).map(([hour]) => hour);
  if (busy.length === 0) return [];
  const first = Math.min(...busy);
  const last = Math.max(...busy);
  return Array.from({ length: last - first + 1 }, (_, index) => ({
    hour: first + index,
    value: byHour.get(first + index) ?? 0,
  }));
}
