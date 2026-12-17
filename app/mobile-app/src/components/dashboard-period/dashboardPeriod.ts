import { fromZonedTime } from 'date-fns-tz';
import {
  REPORT_PERIODS,
  resolveReportRange,
  type ReportPeriod,
  type ReportPeriodChoice,
  type StatementRange,
} from '@duncit/utils';

/**
 * The periods a studio dashboard is read over: Today, This week, This month,
 * Last 3 months, This year, This financial year and Custom. They are the
 * shared report periods (@duncit/utils report-period), so a period covers the
 * same days here as on mWeb and the Partner app, and a custom period obeys the
 * wallet statement's rules (no future day, at most 366 days).
 */
export const DASHBOARD_PERIODS = REPORT_PERIODS;

export type DashboardPeriod = ReportPeriod;

export type DashboardPeriodChoice = ReportPeriodChoice;

/** A dashboard opens on today: what a venue, host or club wants to see first. */
export const DEFAULT_PERIOD: DashboardPeriodChoice = { preset: 'TODAY', from: '', to: '' };

/** The instants a period covers, as the dashboard queries take them, and its days, for display. */
export interface DashboardWindow {
  /** First instant of the first day, ISO. */
  from: string;
  /** Last instant of the last day, ISO. */
  to: string;
  days: StatementRange;
}

const DAY_MS = 86_400_000;

/** The calendar day after a 'yyyy-MM-dd' day. */
const dayAfter = (day: string): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);

/**
 * The window a choice asks for at `now`. Days are read in the business time
 * zone (Admin > Settings), so "Today" starts at Kolkata midnight wherever
 * the phone is.
 */
export function dashboardWindow(
  choice: Readonly<DashboardPeriodChoice>,
  now: Date,
  timeZone: string,
): DashboardWindow {
  const days = resolveReportRange(choice, now, timeZone);
  const start = fromZonedTime(`${days.from}T00:00:00`, timeZone);
  // The last instant before the zone's next midnight, so a day that is not 24 hours long still ends right.
  const end = fromZonedTime(`${dayAfter(days.to)}T00:00:00`, timeZone).getTime() - 1;
  return { from: start.toISOString(), to: new Date(end).toISOString(), days };
}
