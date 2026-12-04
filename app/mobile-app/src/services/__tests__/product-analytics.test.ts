import { AppState, type AppStateStatus, type GestureResponderEvent } from 'react-native';
import { makeConsent, serializeConsent } from '@duncit/utils';
import type { ProductEventPayload } from '@duncit/user-core';

import {
  ClickstreamClientConfigDocument,
  RecordAppEventsDocument,
} from '@/graphql/product-analytics';
import { graphqlRequest } from '@/services/graphql.client';
import { getItem } from '@/services/secure-storage';
import { clearStoredQueue } from '@/services/clickstream/queueStorage';
import { useConsentStore } from '@/stores/consent.store';
import { clickstreamConfig } from '@/utils/clickstream-fixture';

// jest.setup mocks this module for every other suite; this one tests it.
jest.unmock('@/services/product-analytics');

const mockRoute = { name: '' };
const mockCapture = {
  exposure: { register: jest.fn(), unregister: jest.fn(), schedule: jest.fn() },
  touch: jest.fn(),
  sync: jest.fn(),
  leaveScreen: jest.fn(),
  background: jest.fn(),
};

jest.mock('@/navigation/navigationRef', () => ({
  navigationRef: { getCurrentRoute: () => (mockRoute.name ? { name: mockRoute.name } : undefined) },
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/services/secure-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));
jest.mock('@/services/device', () => ({ deviceModel: () => 'Pixel 9' }));
jest.mock('@/services/clickstream/queueStorage', () => ({
  createFileQueueStorage: () => ({ load: async () => [], save: async () => undefined }),
  clearStoredQueue: jest.fn(async () => undefined),
}));
jest.mock('@/services/clickstream/sessionCapture', () => ({
  createSessionCapture: () => mockCapture,
}));
jest.mock('@/services/clickstream/navigation', () => ({
  ...jest.requireActual('@/services/clickstream/navigation'),
  watchNavigationInput: () => () => undefined,
}));

const analytics = jest.requireActual<typeof import('@/services/product-analytics')>(
  '@/services/product-analytics',
);
const request = jest.mocked(graphqlRequest);
const flush = () => new Promise((resolve) => setImmediate(resolve));

let appState: ((state: AppStateStatus) => void) | undefined;
const removeAppState = jest.fn();

/** Every event that reached recordAppEvents so far. */
const sentEvents = (): ProductEventPayload[] =>
  request.mock.calls
    .filter(([document]) => document === RecordAppEventsDocument)
    .flatMap(([, variables]) => (variables as { events: ProductEventPayload[] }).events);

const touch = (pageX: number, pageY: number) =>
  ({ nativeEvent: { pageX, pageY } }) as GestureResponderEvent;

let stop: () => void = () => undefined;

beforeAll(async () => {
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type, handler) => {
    if (type === 'change') appState = handler as (state: AppStateStatus) => void;
    return { remove: removeAppState };
  });
  jest
    .mocked(getItem)
    .mockResolvedValue(serializeConsent(makeConsent({ analytics: true, marketing: false })));
  request.mockImplementation(async (document) => {
    if (document === ClickstreamClientConfigDocument) {
      return {
        clickstreamClientConfig: clickstreamConfig({
          features: ['heatmap_collection', 'form_metadata'],
        }),
      } as never;
    }
    return { recordAppEvents: 1 } as never;
  });
  stop = analytics.startProductAnalytics();
  await flush();
  await flush();
});

afterAll(() => stop());

describe('startProductAnalytics', () => {
  it('opens once consent is read, loads the runtime config, then lets capture decide', () => {
    expect(request).toHaveBeenCalledWith(
      ClickstreamClientConfigDocument,
      expect.objectContaining({ platform: 'ios' }),
      { auth: true },
    );
    expect(mockCapture.sync).toHaveBeenCalled();
  });

  it('records each new screen once, ending the last one’s capture first', () => {
    mockRoute.name = 'Home';
    analytics.trackCurrentScreen();
    analytics.trackCurrentScreen();
    expect(mockCapture.leaveScreen).toHaveBeenCalledTimes(1);
    mockRoute.name = '';
    analytics.trackCurrentScreen();
    expect(mockCapture.leaveScreen).toHaveBeenCalledTimes(1);
  });

  it('gives a shared control’s press the position the root saw, and sends no extra tap for it', async () => {
    jest.useFakeTimers();
    analytics.rootTouchHandlers.onTouchStart(touch(0, 0));
    analytics.trackPress({ id: 'join-button', name: 'Join', type: 'button' });
    analytics.rootTouchHandlers.onTouchEnd(touch(0, 0));
    jest.runAllTimers();
    analytics.rootTouchHandlers.onTouchStart(touch(0, 0));
    analytics.rootTouchHandlers.onTouchCancel();
    jest.useRealTimers();
    appState?.('background');
    await flush();
    const events = sentEvents();
    expect(events.find((event) => event.event_name === 'element_click')).toMatchObject({
      element_id: 'join-button',
      x: 0,
      y: 0,
      screen_name: 'Home',
    });
    expect(events.some((event) => event.event_name === 'element_tap')).toBe(false);
    expect(events.map((event) => event.event_name)).toEqual(
      expect.arrayContaining(['app_open', 'screen_view', 'app_background']),
    );
    expect(mockCapture.background).toHaveBeenCalled();
  });

  it('sends form metadata by field name only, flags the third failure, and reports render errors by name', async () => {
    appState?.('active');
    await flush();
    analytics.trackFormField('focus', 'email');
    analytics.trackFormField('blur', 'email', true);
    analytics.trackFormField('invalid', 'email');
    analytics.trackFormField('invalid', 'email');
    analytics.trackFormField('invalid', 'email');
    analytics.reportRenderError(new TypeError('Cannot read secret'));
    analytics.trackProductEvent('search_performed', { properties: { results: 3 } });
    appState?.('background');
    await flush();
    const names = sentEvents().map((event) => event.event_name);
    expect(names).toEqual(
      expect.arrayContaining([
        'field_focused',
        'field_blurred',
        'validation_failed',
        'repeated_validation_failure',
        'render_error',
        'search_performed',
        'app_foreground',
      ]),
    );
    const blurred = sentEvents().find((event) => event.event_name === 'field_blurred');
    expect(blurred).toMatchObject({
      element_id: 'email',
      properties_json: JSON.stringify({ filled: true }),
    });
    const crash = sentEvents().find((event) => event.event_name === 'render_error');
    expect(crash).toMatchObject({ error_code: 'TypeError' });
    expect(JSON.stringify(crash)).not.toContain('secret');
    expect(analytics.clickstreamFeature('form_metadata')).toBe(true);
    expect(analytics.clickstreamFeature('screen_recording')).toBe(false);
  });

  it('deletes the offline queue and re-decides capture when the analytics consent is withdrawn', () => {
    mockCapture.sync.mockClear();
    useConsentStore.getState().setChoice(makeConsent({ analytics: true, marketing: true }));
    expect(clearStoredQueue).not.toHaveBeenCalled();
    useConsentStore.getState().setChoice(makeConsent({ analytics: false, marketing: false }));
    expect(clearStoredQueue).toHaveBeenCalledTimes(1);
    expect(mockCapture.sync).toHaveBeenCalledTimes(1);
    analytics.trackFormField('focus', 'phone');
  });

  it('exposes the tracked-view registry of the session capture', () => {
    expect(analytics.registerTrackedView).toBe(mockCapture.exposure.register);
    expect(analytics.unregisterTrackedView).toBe(mockCapture.exposure.unregister);
    expect(analytics.scheduleExposureMeasure).toBe(mockCapture.exposure.schedule);
  });
});

describe('teardown', () => {
  it('unsubscribes from the app lifecycle', () => {
    stop();
    expect(removeAppState).toHaveBeenCalled();
    stop = () => undefined;
  });
});
