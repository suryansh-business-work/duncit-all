import { consentAllows, readWebConsent } from '@duncit/utils';
import { callGraphql, type ExperienceSettings } from './api';
import { Bag } from './bag';
import type { StoreArea } from './store';
import type { Disposer, WxDevice, WxEventType, WxItem, WxPlacement } from './types';

const RECORD_EVENTS =
  'mutation RecordWebsiteExperience($input: WebsiteExperienceEventsInput!) { recordWebsiteExperienceEvents(input: $input) }';

const MAX_BATCH = 20;
const FLUSH_MS = 2000;
/** The longest error text a page reports. */
const MAX_MESSAGE = 200;

interface EventRow {
  type: WxEventType;
  kind: WxItem['kind'];
  entity_id: string;
  component_id: string;
  variant: string | null;
  first: boolean;
  message?: string;
}

export interface Tracker {
  track(type: WxEventType, item: WxItem, variant: string | null, message?: string): void;
  /** Sends what is waiting. */
  flush(): void;
  dispose: Disposer;
}

export interface TrackerOptions {
  settings: Pick<ExperienceSettings, 'graphqlUrl' | 'app' | 'site'>;
  path: string;
  store: StoreArea;
  device: () => WxDevice;
  slots: () => WxPlacement[];
}

export const mayCount = (): boolean => consentAllows(readWebConsent(), 'analytics');

/** Types counted once for a component in a page view; a press counts every time. */
const ONCE: ReadonlySet<WxEventType> = new Set(['ELIGIBLE', 'IMPRESSION']);

type Gtag = (command: 'event', name: string, details: Readonly<Record<string, string>>) => void;

/** The same event for Google Analytics, when this visitor's page has it. */
function tellGoogle(row: EventRow): void {
  const { gtag } = globalThis as { gtag?: Gtag };
  gtag?.('event', `wx_${row.type.toLowerCase()}`, { wx_kind: row.kind, wx_entity: row.entity_id, wx_component: row.component_id });
}

/**
 * Counts what a page showed. Nothing is kept or sent for a visitor who did not
 * allow analytics: an event of theirs is dropped as it happens, never stored
 * for later.
 */
export function createTracker({ settings, path, store, device, slots }: TrackerOptions): Tracker {
  const bag = new Bag();
  const counted = new Set<string>();
  let waiting: EventRow[] = [];
  let slotsSent = false;
  let timer: Bag | null = null;

  const send = async (events: EventRow[], last: boolean): Promise<void> => {
    const input = {
      batch_id: globalThis.crypto.randomUUID(),
      site: settings.site,
      path,
      device: device(),
      slots: slotsSent ? undefined : slots(),
      events,
    };
    slotsSent = true;
    try {
      await callGraphql(settings, RECORD_EVENTS, { input }, last);
    } catch (error) {
      // Figures are never worth a retry: the visitor may be offline or leaving.
      console.warn('website experience figures were not sent', error);
    }
  };

  const flush = (last = false): void => {
    timer?.dispose();
    timer = null;
    const events = waiting;
    waiting = [];
    // Consent taken back since they happened takes these with it.
    if (events.length > 0 && mayCount()) send(events, last);
  };

  const isFirst = (type: WxEventType, item: WxItem): boolean => {
    const key = `first:${item.component_id}:${type}`;
    if (store.get(key) !== null) return false;
    store.set(key, '1');
    return true;
  };

  bag.on(document, 'visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush(true);
  });

  return {
    track(type, item, variant, message) {
      const once = `${type}:${type === 'ELIGIBLE' ? item.entity_id : item.component_id}`;
      if (!mayCount() || (ONCE.has(type) && counted.has(once))) return;
      counted.add(once);
      const row: EventRow = {
        type,
        kind: item.kind,
        entity_id: item.entity_id,
        component_id: item.component_id,
        variant,
        first: isFirst(type, item),
        ...(message === undefined ? {} : { message: message.slice(0, MAX_MESSAGE) }),
      };
      tellGoogle(row);
      waiting.push(row);
      if (waiting.length >= MAX_BATCH) {
        flush();
      } else if (!timer) {
        timer = new Bag();
        timer.after(FLUSH_MS, () => flush());
      }
    },
    flush: () => flush(true),
    dispose() {
      flush(true);
      bag.dispose();
    },
  };
}

/** A preview counts nothing. */
export const silentTracker: Tracker = { track: () => undefined, flush: () => undefined, dispose: () => undefined };
