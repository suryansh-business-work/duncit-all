import type { CampaignHeatCell } from '../queries';

export const HOURS: readonly number[] = Array.from({ length: 24 }, (_, hour) => hour);

/** The weekday numbers the server counts by, Monday first. 1 is Sunday. */
export const WEEKDAYS: readonly number[] = [2, 3, 4, 5, 6, 7, 1];

/** An hour as the admin's time format reads it. */
export const hourText = (hour: number): string => `${String(hour).padStart(2, '0')}:00`;

export interface HeatGrid {
  /** By weekday and hour. */
  count: (weekday: number, hour: number) => number;
  /** 0 for a quiet hour, 1 for the busiest. */
  share: (weekday: number, hour: number) => number;
  /** The busiest hour of the week; null while there is nothing to compare. */
  best: CampaignHeatCell | null;
}

export function heatGrid(cells: readonly CampaignHeatCell[]): HeatGrid {
  const counts = new Map(cells.map(({ weekday, hour, count }) => [`${weekday}-${hour}`, count]));
  const best = cells.reduce<CampaignHeatCell | null>((top, cell) => (cell.count > (top?.count ?? 0) ? cell : top), null);
  const count = (weekday: number, hour: number) => counts.get(`${weekday}-${hour}`) ?? 0;
  return { count, share: (weekday, hour) => (best ? count(weekday, hour) / best.count : 0), best };
}
