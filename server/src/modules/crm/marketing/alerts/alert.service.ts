import { logs } from '@observability/log';
import { alertPrefs, type AlertPrefs } from './alert.prefs';
import { ALERT_SOURCES, connectedAccounts } from './alert.sources';
import { ALERT_KINDS, MANAGER_KINDS, type Alert, type AlertKind } from './alert.types';

/**
 * The Marketing portal's bell. The events are the same for everybody, so one
 * reading of them serves every open tab for a few seconds; who may be told of
 * which, and what is new to them, is worked out for each person.
 */
const DAY_MS = 86_400_000;
const WINDOW_MS = 7 * DAY_MS;
const PER_KIND = 40;
const CACHE_MS = 5_000;

export const ALERTS_MAX = 100;
export const ALERTS_DEFAULT = 40;

let cached: { at: number; feed: Promise<Alert[]> } | null = null;

/** Forget the events read last (a test that wrote some directly). */
export const resetAlertCache = () => {
  cached = null;
};

/** The events of a kind; a kind that cannot be read costs none of the others. */
async function readKind(kind: AlertKind, reading: Parameters<(typeof ALERT_SOURCES)[AlertKind]>[0]): Promise<Alert[]> {
  try {
    return await ALERT_SOURCES[kind](reading);
  } catch (error) {
    logs.server.error('marketing-alerts', 'read', { error, kind, msg: `the ${kind} alerts could not be read` });
    return [];
  }
}

async function readFeed(now: number): Promise<Alert[]> {
  const accounts = await connectedAccounts();
  const reading = { since: new Date(now - WINDOW_MS), limit: PER_KIND, accounts };
  const kinds = await Promise.all(ALERT_KINDS.map((kind) => readKind(kind, reading)));
  return kinds.flat().sort((a, b) => b.at.getTime() - a.at.getTime() || a.id.localeCompare(b.id));
}

function feed(now: number): Promise<Alert[]> {
  if (cached && now - cached.at < CACHE_MS) return cached.feed;
  const reading = readFeed(now);
  cached = { at: now, feed: reading };
  // One that failed is not handed to the next person.
  reading.catch(resetAlertCache);
  return reading;
}

export interface AlertFeed {
  items: (Omit<Alert, 'at'> & { at: string; unread: boolean })[];
  unread: number;
  prefs: AlertPrefs;
}

export async function alertsFor(user: { id: string; manager: boolean }, limit: number | null | undefined, now = new Date()): Promise<AlertFeed> {
  const [events, prefs] = await Promise.all([feed(now.getTime()), alertPrefs(user.id, now)]);
  const off = new Set(prefs.off_kinds);
  const told = events.filter(({ kind }) => !off.has(kind) && (user.manager || !MANAGER_KINDS.has(kind)));
  const isNew = ({ at }: Alert) => at > prefs.seen_at;
  return {
    items: told.slice(0, Math.min(Math.max(limit ?? ALERTS_DEFAULT, 1), ALERTS_MAX)).map((alert) => ({ ...alert, at: alert.at.toISOString(), unread: isNew(alert) })),
    unread: told.filter(isNew).length,
    prefs,
  };
}
