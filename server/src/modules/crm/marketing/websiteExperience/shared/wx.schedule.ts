import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import type { WxIssues } from './wx.errors';
import type { WxRecurrence, WxState, WxStatus, WxWindow } from './wx.types';

/**
 * When something shows. A record keeps the windows it is live in; its status is
 * that list, what a person decided, and the server's clock. Nothing has to run
 * for a campaign to start or an occasion to end.
 */

/** A window that may have no end: an evergreen campaign. */
export interface LiveWindow {
  starts_at: Date;
  ends_at: Date | null;
}

const isOpen = (window: LiveWindow, now: Date): boolean => window.starts_at <= now && (!window.ends_at || window.ends_at > now);

export const openWindow = (windows: readonly LiveWindow[], now: Date): LiveWindow | null => windows.find((window) => isOpen(window, now)) ?? null;

export function nextWindow(windows: readonly LiveWindow[], now: Date): LiveWindow | null {
  const ahead = windows.filter((window) => window.starts_at > now).sort((a, b) => a.starts_at.getTime() - b.starts_at.getTime());
  return ahead[0] ?? null;
}

export interface Lifecycle {
  state: WxState;
  /** Occasions only: switched off by hand while its dates stay. */
  enabled?: boolean;
  live_windows: readonly LiveWindow[];
}

export function statusOf(record: Lifecycle, now: Date): WxStatus {
  if (record.state === 'DRAFT' || record.state === 'ARCHIVED') return record.state;
  if (record.state === 'PAUSED' || record.enabled === false) return 'PAUSED';
  if (openWindow(record.live_windows, now)) return 'ACTIVE';
  return nextWindow(record.live_windows, now) ? 'SCHEDULED' : 'EXPIRED';
}

const LIVE_AND_ON = { state: 'LIVE', enabled: { $ne: false } };

/** The same rule as statusOf, for the database. */
export function statusFilter(status: WxStatus, now: Date): Record<string, unknown> {
  const open = { live_windows: { $elemMatch: { starts_at: { $lte: now }, $or: [{ ends_at: null }, { ends_at: { $gt: now } }] } } };
  const ahead = { 'live_windows.starts_at': { $gt: now } };
  switch (status) {
    case 'PAUSED':
      return { $or: [{ state: 'PAUSED' }, { state: 'LIVE', enabled: false }] };
    case 'ACTIVE':
      return { ...LIVE_AND_ON, ...open };
    case 'SCHEDULED':
      return { ...LIVE_AND_ON, $nor: [open], ...ahead };
    case 'EXPIRED':
      return { ...LIVE_AND_ON, $nor: [open, ahead] };
    default:
      return { state: status };
  }
}

/** How many years ahead a yearly occasion is worked out when it is published. */
const YEARS_AHEAD = 15;

/** A moment moved by whole years on the calendar of its zone, so 25 December stays 25 December. 29 February becomes the 28th. */
function inYears(moment: Date, years: number, zone: string): Date {
  const [year, month, rest] = [formatInTimeZone(moment, zone, 'yyyy'), formatInTimeZone(moment, zone, 'MM-dd'), formatInTimeZone(moment, zone, 'HH:mm:ss')];
  const target = Number(year) + years;
  const leap = target % 4 === 0 && (target % 100 !== 0 || target % 400 === 0);
  const day = month === '02-29' && !leap ? '02-28' : month;
  return fromZonedTime(`${target}-${day}T${rest}`, zone);
}

export interface OccasionDates {
  starts_at: Date | null;
  ends_at: Date | null;
  timezone: string;
  recurrence: WxRecurrence;
  windows: readonly WxWindow[];
}

/** Every window an occasion shows in. */
export function occasionWindows(dates: OccasionDates): WxWindow[] {
  if (dates.recurrence === 'CUSTOM') return [...dates.windows].sort((a, b) => a.starts_at.getTime() - b.starts_at.getTime());
  const { starts_at, ends_at, timezone } = dates;
  if (!starts_at || !ends_at) return [];
  if (dates.recurrence === 'NONE') return [{ starts_at, ends_at }];
  return Array.from({ length: YEARS_AHEAD + 1 }, (_one, years) => ({ starts_at: inYears(starts_at, years, timezone), ends_at: inYears(ends_at, years, timezone) }));
}

export function isZone(zone: string): boolean {
  try {
    formatInTimeZone(new Date(), zone, 'yyyy');
    return true;
  } catch {
    return false;
  }
}

/** A moment as the API sends it; null clears it, undefined keeps `current`. */
export function readMoment(raw: string | null | undefined, current: Date | null, at: string, issues: WxIssues): Date | null {
  if (raw === undefined) return current;
  if (raw === null || raw === '') return null;
  const moment = new Date(raw);
  if (Number.isNaN(moment.getTime())) {
    issues.add(at, 'Must be a date and time (ISO 8601).');
    return current;
  }
  return moment;
}

/** The earliest moment after `now` that any of these windows opens or closes. */
export function nextEdge(windows: readonly LiveWindow[], now: Date): Date | null {
  const edges = windows.flatMap((window) => [window.starts_at, window.ends_at]).filter((edge): edge is Date => edge !== null && edge > now);
  return edges.length > 0 ? new Date(Math.min(...edges.map((edge) => edge.getTime()))) : null;
}

export const overlap = (a: LiveWindow, b: LiveWindow): boolean => (!a.ends_at || b.starts_at < a.ends_at) && (!b.ends_at || a.starts_at < b.ends_at);

/** The part of a window inside two days; null when they do not meet. */
export function within(window: LiveWindow, from: Date, to: Date): LiveWindow | null {
  if (window.starts_at >= to || (window.ends_at && window.ends_at <= from)) return null;
  return window;
}
