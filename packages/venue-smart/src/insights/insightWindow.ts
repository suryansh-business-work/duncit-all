import { resolveReportRange, startOfDayInZone, type ReportPeriodChoice, type StatementRange } from '@duncit/utils';

/** The instants a report period covers, as the report queries take them, and its days, for display. */
export interface InsightWindow {
  /** First instant of the first day, ISO. */
  from: string;
  /** Last instant of the last day, ISO. */
  to: string;
  days: StatementRange;
}

/** A report read's variables: the window's instants, with the zone its hours are counted in. */
export const footfallVars = (venueId: string, window: Readonly<InsightWindow>, timeZone: string) => ({ venue_id: venueId, from: window.from, to: window.to, tz: timeZone });

/** The same window for how the tables were used. */
export const floorVars = (venueId: string, window: Readonly<InsightWindow>) => ({ venue_id: venueId, from: window.from, to: window.to });

/** Sales are asked for by whole days. */
export const salesVars = (venueId: string, window: Readonly<InsightWindow>, timeZone: string) => ({ venue_id: venueId, from: window.days.from, to: window.days.to, tz: timeZone });

/** Reports open on today, like the Venue Studio app's. */
export const DEFAULT_INSIGHT_PERIOD: ReportPeriodChoice = { preset: 'TODAY', from: '', to: '' };

const DAY_MS = 86_400_000;

/** The calendar day after a 'yyyy-MM-dd' day. */
const dayAfter = (day: string): string => new Date(Date.parse(`${day}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);

/**
 * The window a period asks for at `now`, the Venue Studio app's dashboard
 * window: days are read in the business time zone, so "Today" starts at that
 * zone's midnight wherever the browser is, and the last instant is the one
 * before the zone's next midnight (a day that is not 24 hours long still ends right).
 */
export function insightWindow(choice: Readonly<ReportPeriodChoice>, now: Date, timeZone: string): InsightWindow {
  const days = resolveReportRange(choice, now, timeZone);
  const start = startOfDayInZone(days.from, timeZone);
  const end = startOfDayInZone(dayAfter(days.to), timeZone) - 1;
  return { from: new Date(start).toISOString(), to: new Date(end).toISOString(), days };
}
