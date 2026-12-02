import { AppState, Dimensions, Platform, type GestureResponderEvent } from 'react-native';
import { fireAndForget } from '@/utils/fire-and-forget';
import {
  CLICKSTREAM_EVENTS,
  createFrustrationDetector,
  createProductTracker,
  deviceTypeForWidth,
  type ElementRef,
  type ProductTracker,
} from '@duncit/user-core';
import { consentAllows } from '@duncit/utils';
import { logs } from '@duncit/logs';

import { RecordAppEventsDocument } from '@/graphql/product-analytics';
import { navigationRef } from '@/navigation/navigationRef';
import { graphqlRequest } from '@/services/graphql.client';
import {
  CLICKSTREAM_PLATFORM,
  clickstreamGate,
  deviceFields,
  refreshClickstreamConfig,
  stopClickstreamConfig,
  watchNetwork,
} from '@/services/clickstream/gate';
import {
  errorName,
  watchApiTiming,
  watchFatalErrors,
  watchMemory,
} from '@/services/clickstream/health';
import { createScreenSignals, watchNavigationInput } from '@/services/clickstream/navigation';
import { clearStoredQueue, createFileQueueStorage } from '@/services/clickstream/queueStorage';
import { createSessionCapture } from '@/services/clickstream/sessionCapture';
import { createTouchCapture, type TouchCapture } from '@/services/clickstream/touches';
import { useConsentStore } from '@/stores/consent.store';
import { appVersion } from '@/utils/app-version';

export { setRecordingRoot } from '@/services/clickstream/recordingControl';
export type { TrackedEntry } from '@/services/clickstream/exposure';

/**
 * Product analytics and the clickstream on the native app: the shared
 * `@duncit/user-core` tracker, fed by React Navigation (every screen, by route
 * name), AppState (launch, background, foreground), the root's touches, the
 * app's shared buttons and form fields, tracked views and scroll containers.
 * Every event passes the clickstream gate (the runtime switches from
 * Analytics) first; batches go to `recordAppEvents` with the same headers as
 * every request — the device id, and the consent the server checks again —
 * and wait in an offline file while the phone has no connection.
 */

/** Phone or tablet by the shorter side, as the device is held either way; the web build goes by width. */
function deviceType(): string {
  const { width, height } = Dimensions.get('window');
  if (CLICKSTREAM_PLATFORM === 'web') return deviceTypeForWidth(width);
  if (Platform.OS === 'ios' && Platform.isPad) return 'tablet';
  return Math.min(width, height) >= 600 ? 'tablet' : 'phone';
}

const analyticsAllowed = () => consentAllows(useConsentStore.getState().choice, 'analytics');
const windowSize = () => Dimensions.get('window');
const launchedAt = Date.now();

let tracker: ProductTracker | null = null;

function productTracker(): ProductTracker {
  tracker ??= createProductTracker({
    platform: CLICKSTREAM_PLATFORM,
    appVersion: appVersion(),
    osVersion: String(Platform.Version),
    deviceType: deviceType(),
    allowed: analyticsAllowed,
    send: (events) =>
      graphqlRequest(RecordAppEventsDocument, { events }, { auth: true }).catch(
        (error: unknown) => {
          logs.mobileApp.warn('product-analytics', 'send', { error, events: events.length });
          // Rethrown so the queue keeps the batch for the next flush.
          throw error;
        },
      ),
    gate: clickstreamGate,
    device: deviceFields,
    storage: createFileQueueStorage(analyticsAllowed),
  });
  return tracker;
}

/** Any taxonomy event, e.g. `search_performed`. */
export function trackProductEvent(...args: Parameters<ProductTracker['track']>): void {
  productTracker().track(...args);
}

const capture = createSessionCapture({
  gate: clickstreamGate,
  tracker: productTracker,
  track: trackProductEvent,
  window: windowSize,
  consent: analyticsAllowed,
});
const screenSignals = createScreenSignals(trackProductEvent);
const formFrustration = createFrustrationDetector();
let touches: TouchCapture | null = null;
let firstScreen = true;

function touchCapture(): TouchCapture {
  touches ??= createTouchCapture({
    gate: clickstreamGate,
    track: trackProductEvent,
    window: windowSize,
    onTap: capture.touch,
  });
  return touches;
}

/** The screen on top now, by its route name — called when navigation is ready and on every change. */
export function trackCurrentScreen(): void {
  const name = navigationRef.getCurrentRoute?.()?.name;
  const active = productTracker();
  if (!name || name === active.currentScreen()) return;
  capture.leaveScreen();
  active.screen(name);
  // The first screen counts from the launch, every later one from its route change.
  screenSignals.changed(name, firstScreen ? launchedAt : undefined);
  firstScreen = false;
  capture.sync();
}

/** A press on one of the app's shared controls, with where it landed when the root saw the touch. */
export function trackPress(element: ElementRef): void {
  const point = touchCapture().pressPoint();
  productTracker().click(element, point ? { micro: point } : undefined);
}

/** A screen failed to render (its error boundary caught it): the error's name, never its message. */
export function reportRenderError(error: unknown): void {
  trackProductEvent(CLICKSTREAM_EVENTS.renderError, {
    micro: { error_code: errorName(error), action_status: 'failure' },
  });
}

/** Whether a clickstream switch is on now — for captures that skip their own work when it is off. */
export const clickstreamFeature = (key: string): boolean => clickstreamGate.feature(key);

/** Form metadata (only while its switch is on): which field, never what it holds. */
export function trackFormField(
  kind: 'focus' | 'blur' | 'invalid',
  field: string,
  filled = false,
): void {
  if (!clickstreamGate.feature('form_metadata')) return;
  const element = { id: field, type: 'field' };
  if (kind === 'focus') trackProductEvent(CLICKSTREAM_EVENTS.fieldFocused, { element });
  else if (kind === 'blur')
    trackProductEvent(CLICKSTREAM_EVENTS.fieldBlurred, { element, properties: { filled } });
  else {
    trackProductEvent(CLICKSTREAM_EVENTS.validationFailed, { element });
    const signal = formFrustration.validationFailed(field);
    if (signal) trackProductEvent(signal, { element });
  }
}

export const registerTrackedView = capture.exposure.register;
export const unregisterTrackedView = capture.exposure.unregister;
export const scheduleExposureMeasure = capture.exposure.schedule;

/** The root view's touch handlers: they observe every touch and never take it. */
export const rootTouchHandlers = {
  onTouchStart: (event: GestureResponderEvent) => touchCapture().start(event.nativeEvent),
  onTouchEnd: (event: GestureResponderEvent) => touchCapture().end(event.nativeEvent),
  onTouchCancel: () => touchCapture().cancel(),
};

/**
 * Root wiring: the offline queue and `app_open` once the stored consent has
 * been read (an event sent before it would be dropped as unconsented), the
 * runtime config, background / foreground as the app comes and goes, and the
 * network, API timing, crash, memory and navigation watchers. Returns the
 * teardown.
 */
export function startProductAnalytics(): () => void {
  const active = productTracker();
  const stops = [
    watchNetwork(),
    watchApiTiming(active, clickstreamGate),
    watchFatalErrors(active),
    watchMemory(active),
    watchNavigationInput(trackProductEvent),
  ];
  useConsentStore
    .getState()
    .hydrate()
    .then(async () => {
      await active.restore();
      active.open();
      await refreshClickstreamConfig();
      capture.sync();
    })
    .catch((error: unknown) => logs.mobileApp.warn('product-analytics', 'open', { error }));
  // Consent withdrawn: the offline file goes, and replay and recording stop.
  const unsubscribeConsent = useConsentStore.subscribe((state, previous) => {
    if (consentAllows(previous.choice, 'analytics') && !consentAllows(state.choice, 'analytics')) {
      fireAndForget(clearStoredQueue());
      capture.sync();
    }
  });
  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      active.foreground();
      // Back in front: pick up a switch changed meanwhile (an emergency stop applies at once).
      fireAndForget(refreshClickstreamConfig().then(capture.sync));
    } else if (state === 'background') {
      capture.background();
      active.background();
    }
  });
  return () => {
    subscription.remove();
    unsubscribeConsent();
    stops.forEach((stop) => stop());
    stopClickstreamConfig();
    capture.background();
    active.stop();
  };
}
