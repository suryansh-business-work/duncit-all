import { fromZonedTime } from 'date-fns-tz';
import {
  resolveStatementRange,
  type StatementPeriodChoice,
  type StatementPreset,
  type StatementRange,
} from '@duncit/utils';

/**
 * The periods a studio dashboard's earnings can be read over. They are the
 * wallet statement's own presets (@duncit/utils statement-period), so "Last
 * 3 months" or "This financial year" covers the same days here as on a
 * statement, and a custom period obeys the same rules (no future day, at most
 * 366 days).
 */
export const DASHBOARD_PERIODS = [
  'LAST_MONTH',
  'LAST_3_MONTHS',
  'THIS_FINANCIAL_YEAR',
  'CUSTOM',
] as const satisfies readonly StatementPreset[];

export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number];

export interface DashboardPeriodChoice extends StatementPeriodChoice {
  preset: DashboardPeriod;
}

/** A dashboard opens on the last three months: long enough for a trend, short enough to be recent. */
export const DEFAULT_PERIOD: DashboardPeriodChoice = { preset: 'LAST_3_MONTHS', from: '', to: '' };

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
 * zone (Admin > Settings), so "Last month" starts at Kolkata midnight wherever
 * the phone is.
 */
export function dashboardWindow(
  choice: Readonly<DashboardPeriodChoice>,
  now: Date,
  timeZone: string,
): DashboardWindow {
  const days = resolveStatementRange(choice, now, timeZone);
  const start = fromZonedTime(`${days.from}T00:00:00`, timeZone);
  // The last instant before the zone's next midnight, so a day that is not 24 hours long still ends right.
  const end = fromZonedTime(`${dayAfter(days.to)}T00:00:00`, timeZone).getTime() - 1;
  return { from: start.toISOString(), to: new Date(end).toISOString(), days };
}
