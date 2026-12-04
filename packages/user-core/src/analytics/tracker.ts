import { makeDeviceId } from '../device';
import { CLICKSTREAM_SCHEMA_VERSION } from './clickstream/events';
import type { ClickstreamGate } from './clickstream/config';
import { createEventQueue, type QueueStorage } from './queue';
import { redactText } from './redact';
import { createSessionClock } from './session';
import {
  PRODUCT_EVENTS,
  type ClickstreamMicro,
  type ProductEventPayload,
  type ProductPlatform,
  type ProductProperties,
} from './taxonomy';

/**
 * The product-analytics tracker every surface runs: mWeb wires it to the
 * router and the document, the native apps to React Navigation and AppState.
 * It owns the parts that must behave the same everywhere — the session, the
 * screen sequence and the foreground time on each screen, batching, redaction
 * and consent — so the numbers on the Analytics console mean the same thing
 * whichever surface they came from.
 *
 * With a clickstream `gate` it also applies the runtime switches to every event
 * before it is queued (a switched-off event never leaves the device), numbers
 * each event within its session, sends `session_started`, and takes the batch
 * size and queue cap from the runtime config.
 */

export interface TrackerOptions {
  platform: ProductPlatform;
  appVersion: string;
  osVersion?: string;
  deviceType?: string;
  /** Sends one batch to the server (`recordAppEvents`). */
  send: (events: ProductEventPayload[]) => Promise<unknown>;
  /** The analytics consent, read at every event: nothing is queued without it. */
  allowed: () => boolean;
  now?: () => number;
  newId?: () => string;
  /** How long an event may wait before its batch leaves. */
  flushAfterMs?: number;
  /** The clickstream runtime switches; without it every event is sent (the behaviour before the switches existed). */
  gate?: ClickstreamGate;
  /** What the surface knows about the device right now (viewport, orientation, build…), added to every event. */
  device?: () => ClickstreamMicro;
  /** Keeps the queue across restarts (the offline queue). */
  storage?: QueueStorage<ProductEventPayload>;
}

/** What an event may say about where it happened, beside its name. */
export interface EventContext {
  path?: string;
  title?: string;
  superCategorySlug?: string | null;
  podId?: string | null;
  properties?: ProductProperties;
  /** Micro-level fields: coordinates, scroll, visibility, entity, status… */
  micro?: ClickstreamMicro;
  /** A duration this event closes (exposure of a hidden element, a screen load, an API call), in ms. */
  durationMs?: number | null;
}

/** The control a click was on. `id` is its test id; `name` its visible or accessible label. */
export interface ElementRef {
  id?: string;
  name?: string;
  type?: string;
  text?: string;
  href?: string;
}

export interface ProductTracker {
  /** The app launched. */
  open(): void;
  /** A screen opened. Repeating the screen on top does nothing. */
  screen(name: string, context?: EventContext): void;
  click(element: ElementRef, context?: EventContext): void;
  /** Any other event (`search_performed`, `element_impression`, `scroll_ended`, …). */
  track(name: string, context?: EventContext & { element?: ElementRef }): void;
  /** The app went to the background: closes the time on the current screen and sends what is queued. */
  background(): void;
  /** The app came back. */
  foreground(): void;
  flush(): Promise<void>;
  /** Stops the pending timer — for teardown. */
  stop(): void;
  /** The screen on top — for surfaces that tag their own captures with it. */
  currentScreen(): string;
  /** The session events are going to; '' before the first event. */
  sessionId(): string;
  /** Loads the offline queue a previous run left. */
  restore(): Promise<void>;
}

const DEFAULT_FLUSH_AFTER_MS = 10_000;
const BACKOFF_MS = 2_000;

/** Events that give way first when the queue is full (the server's VERBOSE priority). */
const VERBOSE = new Set([
  'element_presented', 'element_hidden', 'scroll_started', 'route_changed', 'field_focused', 'field_blurred',
  'element_double_tap', 'element_long_press', 'element_swipe', 'element_drag', 'element_pinch', 'element_zoom', 'element_hover',
  'component_render', 'api_latency', 'frame_drops', 'repeated_click',
]);

function propertiesJson(properties: ProductProperties | undefined): string {
  if (!properties) return '';
  const safe: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(properties)) {
    safe[key] = typeof value === 'string' ? redactText(value, 200) : value;
  }
  return JSON.stringify(safe);
}

export function createProductTracker(options: TrackerOptions): ProductTracker {
  const now = options.now ?? Date.now;
  const newId = options.newId ?? makeDeviceId;
  const flushAfterMs = options.flushAfterMs ?? DEFAULT_FLUSH_AFTER_MS;
  const { gate } = options;
  const session = createSessionClock({ newId });
  const priorityOf = (event: ProductEventPayload) => {
    if (gate?.current()?.unsampled_events.includes(event.event_name)) return 0;
    return VERBOSE.has(event.event_name) ? 2 : 1;
  };
  const queue = createEventQueue<ProductEventPayload>({ send: options.send, priorityOf, storage: options.storage, backoffMs: gate ? BACKOFF_MS : 0, now });
  let timer: ReturnType<typeof setTimeout> | null = null;
  let current = '';
  let shownSince = now();
  let inFront = true;
  let sessionKey = '';
  let sequence = 0;
  let appliedVersion = -1;

  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    return queue.flush();
  };

  const schedule = () => {
    const wait = gate?.current()?.flush_interval_ms ?? flushAfterMs;
    timer ??= setTimeout(() => {
      timer = null;
      flush();
    }, wait);
  };

  /** The runtime config's batch size and queue cap, applied once per config version. */
  const applyLimits = () => {
    const config = gate?.current();
    if (!config || config.version === appliedVersion) return;
    appliedVersion = config.version;
    queue.setLimits({ maxBatch: config.batch_size, maxQueued: config.max_queue });
  };

  /** Foreground time on the current screen since it was shown or the app came back. */
  const dwell = (at: number) => (current && inFront ? Math.max(0, at - shownSince) : null);

  const clickstreamFields = (sessionId: string): ClickstreamMicro => {
    if (!gate) return {};
    if (sessionId !== sessionKey) {
      sessionKey = sessionId;
      sequence = 0;
    }
    const fields: ClickstreamMicro = { schema_version: CLICKSTREAM_SCHEMA_VERSION, sequence: sequence++, config_version: gate.version(), ...options.device?.() };
    // Network type only while its switch is on — the server would drop it anyway.
    if (!gate.feature('network_metadata')) delete fields.network_type;
    return fields;
  };

  const payloadOf = (name: string, at: number, sessionId: string, fields: Partial<ProductEventPayload>, context: EventContext): ProductEventPayload => ({
    event_name: name,
    client_event_id: newId(),
    session_id: sessionId,
    occurred_at: new Date(at).toISOString(),
    platform: options.platform,
    app_version: options.appVersion,
    os_version: options.osVersion ?? '',
    device_type: options.deviceType ?? '',
    screen_name: current,
    previous_screen: '',
    path: context.path ?? '',
    title: redactText(context.title, 180),
    element_id: '',
    element_type: '',
    element_name: '',
    element_text: '',
    target_href: '',
    duration_ms: null,
    super_category_slug: context.superCategorySlug ?? null,
    pod_id: context.podId ?? null,
    properties_json: propertiesJson(context.properties),
    ...clickstreamFields(sessionId),
    ...context.micro,
    ...fields,
  });

  const emit = (name: string, at: number, fields: Partial<ProductEventPayload> = {}, context: EventContext = {}): void => {
    if (!options.allowed()) return;
    applyLimits();
    const touched = session.touch(at);
    const screen = fields.screen_name ?? current;
    if (gate && touched.started && gate.allows('session_started', { screen, sessionId: touched.id })) {
      queue.push(payloadOf('session_started', at, touched.id, {}, {}));
    }
    if (gate && !gate.allows(name, { screen, component: fields.element_id || undefined, sessionId: touched.id })) return;
    queue.push(payloadOf(name, at, touched.id, fields, context));
    schedule();
  };

  const elementFields = (element: ElementRef): Partial<ProductEventPayload> => ({
    element_id: element.id ?? '',
    element_type: element.type ?? '',
    element_name: redactText(element.name, 180),
    element_text: redactText(element.text, 120),
    target_href: element.href ?? '',
  });

  return {
    open: () => emit(PRODUCT_EVENTS.appOpen, now()),
    screen(name, context) {
      if (!name || name === current) return;
      const at = now();
      const previous = current;
      const spent = dwell(at);
      current = name;
      shownSince = at;
      emit(PRODUCT_EVENTS.screenView, at, { screen_name: name, previous_screen: previous, duration_ms: spent }, context);
    },
    click: (element, context) => emit(PRODUCT_EVENTS.elementClick, now(), elementFields(element), context),
    track(name, context = {}) {
      const duration = typeof context.durationMs === 'number' ? { duration_ms: Math.max(0, Math.round(context.durationMs)) } : {};
      emit(name, now(), { ...(context.element ? elementFields(context.element) : {}), ...duration }, context);
    },
    background() {
      if (!inFront) return;
      const at = now();
      emit(PRODUCT_EVENTS.appBackground, at, { duration_ms: dwell(at) });
      inFront = false;
      flush();
    },
    foreground() {
      if (inFront) return;
      inFront = true;
      shownSince = now();
      emit(PRODUCT_EVENTS.appForeground, shownSince);
    },
    flush,
    stop() {
      if (timer) clearTimeout(timer);
      timer = null;
    },
    currentScreen: () => current,
    sessionId: () => session.peek() ?? '',
    restore: () => queue.restore(),
  };
}
