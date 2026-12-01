import { readStored, type WxStore } from './store';
import type { WxItem, WxSafeguards } from './types';

/**
 * What a visitor has already seen, closed or done, and whether that keeps a
 * component away from them now. Times are the server's, in milliseconds.
 */

const HOUR_MS = 3_600_000;

interface Seen {
  count: number;
  last: number;
}

const NEVER: Seen = { count: 0, last: 0 };

const seenKey = (item: WxItem) => `seen:${item.component_id}`;
const sessionKey = (item: WxItem) => `session:${item.component_id}`;
const dismissedKey = (item: WxItem) => `dismissed:${item.component_id}`;
const convertedKey = (item: WxItem) => `converted:${item.entity_id}`;
const INTRUSIVE_KEY = 'intrusive';

/** Counts one showing. */
export function recordView(item: WxItem, store: WxStore, now: number): void {
  const { count } = readStored(store.local, seenKey(item), NEVER);
  store.local.set(seenKey(item), JSON.stringify({ count: count + 1, last: now }));
  store.session.set(sessionKey(item), '1');
}

/** Remembers that the visitor closed it. */
export const recordDismissal = (item: WxItem, store: WxStore, now: number): void =>
  store.local.set(dismissedKey(item), String(now + item.dismiss_hours * HOUR_MS));

/** Remembers that the visitor did what the campaign is for. */
export const recordConversion = (item: WxItem, store: WxStore): void => store.local.set(convertedKey(item), '1');

function isTooOften(item: WxItem, store: WxStore, now: number): boolean {
  if (item.frequency === 'ONCE_PER_SESSION') return store.session.get(sessionKey(item)) !== null;
  if (item.frequency !== 'ONCE_PER_PERIOD') return false;
  const { count, last } = readStored(store.local, seenKey(item), NEVER);
  return count > 0 && now - last < item.frequency_hours * HOUR_MS;
}

/** Whether this visitor is done with a component for now. */
export function isSpent(item: WxItem, store: WxStore, now: number): boolean {
  if (Number(store.local.get(dismissedKey(item)) ?? 0) > now) return true;
  if (item.suppress_after_conversion && store.local.get(convertedKey(item)) !== null) return true;
  if (item.max_views > 0 && readStored(store.local, seenKey(item), NEVER).count >= item.max_views) return true;
  return isTooOften(item, store, now);
}

/** Counts one interruption. */
export function recordInterruption(store: WxStore, now: number): void {
  const { count } = readStored(store.session, INTRUSIVE_KEY, NEVER);
  store.session.set(INTRUSIVE_KEY, JSON.stringify({ count: count + 1, last: now }));
}

/** How long the next interruption has to wait, in milliseconds; null when this session has had its share. */
export function interruptionWait(safeguards: WxSafeguards, store: WxStore, now: number): number | null {
  const { count, last } = readStored(store.session, INTRUSIVE_KEY, NEVER);
  if (count >= safeguards.max_intrusive) return null;
  return count === 0 ? 0 : Math.max(0, last + safeguards.cooldown_seconds * 1000 - now);
}
