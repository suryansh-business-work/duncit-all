import { AppState, Dimensions, Platform, type GestureResponderEvent } from 'react-native';
import {
  CLICKSTREAM_EVENTS,
  createFrustrationDetector,
  createProductTracker,
  type ElementRef,
  type ProductTracker,
} from '@duncit/user-core';
import { fireAndForget, logs } from '@duncit/logs';

import { CrmAppRecordAppEventsDocument } from '@/graphql/productAnalytics';
import { navigationRef } from '@/navigation/navigationRef';
import { appVersion } from '@/services/feedback';
import { gqlRequest } from '@/services/graphql.client';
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
import { analyticsOn, useAnalyticsConsentStore } from '@/stores/analyticsConsent.store';
import { useAuthStore } from '@/stores/auth.store';

export { setRecordingRoot } from '@/services/clickstream/recordingControl';

/**
 * Usage analytics in the Duncit CRM app — the member app's tracker and
 * clickstream with the CRM transport (platform crm_android / crm_ios): React
 * Navigation screens, AppState, the root's touches, the shared buttons and
 * text fields, tracked views, scroll containers and the CRM's own business
 * events (crm_lead_viewed, crm_call_logged, …). Only while the signed-in
 * person has acknowledged the analytics notice and not turned analytics off
 * in Settings; never a field's value, call content or a WhatsApp message.
 */

const analyticsAllowed = () => analyticsOn(useAnalyticsConsentStore.getState());
const windowSize = () => Dimensions.get('window');
const launchedAt = Date.now();

function deviceType(): string {
  const { width, height } = Dimensions.get('window');
  if (Platform.OS === 'ios' && Platform.isPad) return 'tablet';
  return Math.min(width, height) >= 600 ? 'tablet' : 'phone';
}

let tracker: ProductTracker | null = null;

function productTracker(): ProductTracker {
  tracker ??= createProductTracker({
    platform: CLICKSTREAM_PLATFORM,
    appVersion: appVersion(),
    osVersion: String(Platform.Version),
    deviceType: deviceType(),
    allowed: analyticsAllowed,
    send: (events) =>
      gqlRequest(CrmAppRecordAppEventsDocument, { events }).catch((error: unknown) => {
        logs.crmApp.warn('crm-app/product-analytics', 'send', { error, events: events.length });
        // Rethrown so the queue keeps the batch for the next flush.
        throw error;
      }),
    gate: clickstreamGate,
    device: deviceFields,
    storage: createFileQueueStorage(analyticsAllowed),
  });
  return tracker;
}

/** Any taxonomy event, e.g. `crm_lead_viewed`. */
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

/** The screen on top now, by its route name — NavigationContainer's onReady and onStateChange. */
export function trackCurrentScreen(): void {
  const name = navigationRef.isReady() ? navigationRef.getCurrentRoute()?.name : undefined;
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
  else if (kind === 'blur') {
    trackProductEvent(CLICKSTREAM_EVENTS.fieldBlurred, { element, properties: { filled } });
  } else {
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

/** The consent follows the signed-in person: the notice and the switch are theirs. */
function followSignedInPerson(): () => void {
  const apply = () => {
    const { status, user } = useAuthStore.getState();
    useAnalyticsConsentStore
      .getState()
      .setUser(status === 'signedIn' ? (user?.user_id ?? null) : null);
  };
  apply();
  return useAuthStore.subscribe(apply);
}

/**
 * Root wiring: the stored analytics answer, the offline queue and `app_open`,
 * the runtime config, background / foreground, and the network, API timing,
 * crash, memory and navigation watchers. Turning analytics off deletes the
 * offline file and stops replay and recording at once. Returns the teardown.
 */
export function startProductAnalytics(): () => void {
  const active = productTracker();
  const stops = [
    followSignedInPerson(),
    watchNetwork(),
    watchApiTiming(active, clickstreamGate),
    watchFatalErrors(active),
    watchMemory(active),
    watchNavigationInput(trackProductEvent),
  ];
  useAnalyticsConsentStore
    .getState()
    .hydrate()
    .then(async () => {
      await active.restore();
      active.open();
      await refreshClickstreamConfig();
      capture.sync();
    })
    .catch((error: unknown) => logs.crmApp.warn('crm-app/product-analytics', 'open', { error }));
  const unsubscribeConsent = useAnalyticsConsentStore.subscribe((state, previous) => {
    const on = analyticsOn(state);
    if (on === analyticsOn(previous)) return;
    if (!on)
      fireAndForget(clearStoredQueue(), logs.crmApp, 'crm-app/product-analytics', 'clearQueue');
    capture.sync();
  });
  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      active.foreground();
      // Back in front: pick up a switch changed meanwhile (an emergency stop applies at once).
      fireAndForget(
        refreshClickstreamConfig().then(capture.sync),
        logs.crmApp,
        'crm-app/product-analytics',
        'config',
      );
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
