import { GraphQLError } from 'graphql';
import { fromZonedTime } from 'date-fns-tz';
import { getAppTimeZone } from '@utils/app-time';
import { checkRange } from '../appInsights/appInsights.read';
import { dayKeyIn } from '../entity/window';

/**
 * Calendar days for App Downloads. A reader asks in the admin's zone (Admin >
 * Settings — Asia/Kolkata for Duncit): "today", "the last 7 days". Duncit's
 * own counts (first opens, registrations, active users) are cut on those
 * days. The stores' official numbers are kept on the stores' own days, which
 * carry the same date — the store day "2026-12-04" is Google's Pacific day or
 * Apple's UTC day of that date, said so beside every store figure.
 */

const DAY_MS = 86_400_000;
const DEFAULT_RANGE_DAYS = 30;

export interface DayRange {
  /** yyyy-MM-dd, inclusive. */
  from: string;
  to: string;
}

export const addDays = (day: string, days: number): string =>
  new Date(Date.parse(`${day}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** Days in an inclusive range; 0 when it is reversed. */
export const daysIn = (range: DayRange): number =>
  Math.max(0, Math.round((Date.parse(`${range.to}T00:00:00Z`) - Date.parse(`${range.from}T00:00:00Z`)) / DAY_MS) + 1);

/** Every day of the range, oldest first. */
export function eachDay(range: DayRange): string[] {
  const out: string[] = [];
  for (let day = range.from; day <= range.to; day = addDays(day, 1)) out.push(day);
  return out;
}

export const appZone = (): string => getAppTimeZone();

/** Today in the admin's zone. */
export const today = (now = new Date(), zone = appZone()): string => dayKeyIn(now, zone);

/** The instants a range of the zone's days covers: [start, end). */
export function instantsOf(range: DayRange, zone = appZone()): { start: Date; end: Date } {
  return {
    start: fromZonedTime(`${range.from}T00:00:00`, zone),
    end: fromZonedTime(`${addDays(range.to, 1)}T00:00:00`, zone),
  };
}

/**
 * The range a reader asked for: both ends, or neither (the last 30 days to
 * today). Refuses a malformed, reversed, over-long or future range.
 */
export function requestedRange(from?: string | null, to?: string | null, now = new Date()): DayRange {
  const last = today(now);
  const range = from && to ? { from, to } : { from: addDays(last, 1 - DEFAULT_RANGE_DAYS), to: last };
  checkRange(range.from, range.to);
  if (range.to > last) {
    throw new GraphQLError('The range cannot end after today.', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return range;
}

/** The same number of days immediately before a range. */
export function previousRange(range: DayRange): DayRange {
  const length = daysIn(range);
  return { from: addDays(range.from, -length), to: addDays(range.from, -1) };
}

/** The presets the summary reports, each ending today (yesterday ends yesterday). */
export function summaryPeriods(now = new Date()): Array<{ key: string } & DayRange> {
  const last = today(now);
  const back = (days: number) => ({ from: addDays(last, 1 - days), to: last });
  return [
    { key: 'TODAY', from: last, to: last },
    { key: 'YESTERDAY', from: addDays(last, -1), to: addDays(last, -1) },
    { key: 'LAST_7_DAYS', ...back(7) },
    { key: 'LAST_30_DAYS', ...back(30) },
    { key: 'LAST_90_DAYS', ...back(90) },
  ];
}
