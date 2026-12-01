import type { Day } from '../../lib/types';

const DAY_MS = 86_400_000;

/** Every day of the window: one nothing ran on is drawn as nothing, not left out. */
export function fillDays(rows: readonly Day[], days: number, now: Date, dayKey: (date: Date) => string): Day[] {
  const byDate = new Map(rows.map((row) => [row.date, row]));
  return Array.from({ length: days }, (_day, index) => {
    const date = dayKey(new Date(now.getTime() - (days - 1 - index) * DAY_MS));
    return byDate.get(date) ?? { date, runs: 0, succeeded: 0, failed: 0, stopped: 0, no_output: 0, average_ms: 0 };
  });
}
