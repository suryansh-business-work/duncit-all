import {
  createProductTracker,
  deviceTypeForWidth,
  type ProductEventPayload,
  type ProductTracker,
  type QueueStorage,
} from '@duncit/user-core';
import { consentAllows, readWebConsent } from '@duncit/utils';
import { clickstreamGate, deviceFields } from './clickstream/gate';

/**
 * mWeb's one product-analytics tracker (the shared `@duncit/user-core` one,
 * twin of the native app's `services/product-analytics.ts`). One per tab, so
 * the session and the screen sequence survive every route change.
 * `useClickstreamTracking` connects it to Apollo; any page may then report a
 * taxonomy event through `trackProductEvent` (the search page does).
 *
 * Every event passes the clickstream gate (runtime switches) first, and the
 * queue is kept in localStorage so a closed tab sends what it held next time.
 */

type Send = (events: ProductEventPayload[]) => Promise<unknown>;

let send: Send | null = null;
let tracker: ProductTracker | null = null;

const QUEUE_KEY = 'duncit.clickstream.queue';
/** A queue left by a tab closed offline is kept at most this big (events are small, localStorage is not). */
const MAX_STORED = 200;

/** The offline queue in localStorage — only while analytics consent stands, emptied when it is withdrawn. */
export const localQueueStorage: QueueStorage<ProductEventPayload> = {
  load: async () => {
    const raw = globalThis.localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    globalThis.localStorage.removeItem(QUEUE_KEY);
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ProductEventPayload[]).slice(-MAX_STORED) : [];
  },
  save: async (items) => {
    if (items.length === 0 || !consentAllows(readWebConsent(), 'analytics')) {
      globalThis.localStorage.removeItem(QUEUE_KEY);
      return;
    }
    globalThis.localStorage.setItem(QUEUE_KEY, JSON.stringify(items.slice(-MAX_STORED)));
  },
};

export function productTracker(): ProductTracker {
  tracker ??= createProductTracker({
    platform: 'mweb',
    appVersion: __APP_VERSION__,
    deviceType: deviceTypeForWidth(globalThis.window.innerWidth),
    // Read at every event: the moment the visitor answers the banner, it applies.
    allowed: () => consentAllows(readWebConsent(), 'analytics'),
    // Rejected until connected, so the queue keeps the events for the next flush.
    send: (events) => (send ? send(events) : Promise.reject(new Error('Product analytics is not connected yet'))),
    gate: clickstreamGate,
    device: deviceFields,
    storage: localQueueStorage,
  });
  return tracker;
}

/** Hands the tracker its transport — the Apollo mutation. */
export function connectProductAnalytics(next: Send): void {
  send = next;
}

/** Any taxonomy event beside screens and clicks, e.g. `search_performed`. */
export function trackProductEvent(...args: Parameters<ProductTracker['track']>): void {
  productTracker().track(...args);
}
