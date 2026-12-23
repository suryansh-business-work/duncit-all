import { useMemo } from 'react';
import { useDateFormat } from '@duncit/app-settings';
import { startOfDayInZone, type ReportPeriodChoice } from '@duncit/utils';
import { insightWindow, type InsightWindow } from './insightWindow';

const NOON_MS = 12 * 3_600_000;

/**
 * The window a report period covers, in the business time zone. It is read at
 * noon of today in that zone, so it only moves when the day does.
 */
export function useInsightWindow(choice: Readonly<ReportPeriodChoice>): { window: InsightWindow; timeZone: string } {
  const fmt = useDateFormat({ timeZoneAware: true });
  const today = fmt.dayKey(fmt.now());
  const window = useMemo(() => insightWindow(choice, new Date(startOfDayInZone(today, fmt.timeZone) + NOON_MS), fmt.timeZone), [choice, fmt.timeZone, today]);
  return { window, timeZone: fmt.timeZone };
}
