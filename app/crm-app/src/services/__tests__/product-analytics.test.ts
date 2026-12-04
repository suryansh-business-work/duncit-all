import { AppState, Platform, type AppStateStatus, type GestureResponderEvent } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { ProductEventPayload } from '@duncit/user-core';

import {
  CrmAppClickstreamClientConfigDocument,
  CrmAppRecordAppEventsDocument,
} from '@/graphql/productAnalytics';
import { gqlRequest } from '@/services/graphql.client';
import { clearStoredQueue } from '@/services/clickstream/queueStorage';
import { useAnalyticsConsentStore } from '@/stores/analyticsConsent.store';
import { useAuthStore } from '@/stores/auth.store';
import { clickstreamConfig } from '@/test-clickstream-fixture';

// jest.setup mocks this module for every other suite; this one tests it.
jest.unmock('@/services/product-analytics');

// The platform the module read when it loaded (the test environment's OS): crm_ios or crm_android.
const CRM_PLATFORM = Platform.OS === 'ios' ? 'crm_ios' : 'crm_android';

const mockRoute = { name: '' };
type MockCapture = Record<'touch' | 'sync' | 'leaveScreen' | 'background', jest.Mock> & {
  exposure: Record<'register' | 'unregister' | 'schedule', jest.Mock>;
};

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
// The package's own mock: the real NetInfo would keep probing reachability after the suite ends.
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: jest.requireActual('@react-native-community/netinfo/jest/netinfo-mock.js'),
}));
jest.mock('@/navigation/navigationRef', () => ({
  navigationRef: {
    isReady: () => true,
    getCurrentRoute: () => (mockRoute.name ? { name: mockRoute.name } : undefined),
  },
}));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@/services/clickstream/queueStorage', () => ({
  createFileQueueStorage: () => ({ load: async () => [], save: async () => undefined }),
  clearStoredQueue: jest.fn(async () => undefined),
}));
// Built inside the factory: the auth store import above loads product-analytics before this file's own consts exist.
jest.mock('@/services/clickstream/sessionCapture', () => {
  const capture = {
    exposure: { register: jest.fn(), unregister: jest.fn(), schedule: jest.fn() },
    touch: jest.fn(),
    sync: jest.fn(),
    leaveScreen: jest.fn(),
    background: jest.fn(),
  };
  return { createSessionCapture: () => capture, mockCapture: capture };
});
const { mockCapture } = jest.requireMock<{ mockCapture: MockCapture }>(
  '@/services/clickstream/sessionCapture',
);
jest.mock('@/services/clickstream/navigation', () => ({
  ...jest.requireActual('@/services/clickstream/navigation'),
  watchNavigationInput: () => () => undefined,
}));

const analytics = jest.requireActual<typeof import('@/services/product-analytics')>(
  '@/services/product-analytics',
);
const request = jest.mocked(gqlRequest);
const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const flush = () => new Promise((resolve) => setImmediate(resolve));

let appState: ((state: AppStateStatus) => void) | undefined;

const sentEvents = (): ProductEventPayload[] =>
  request.mock.calls
    .filter(([document]) => document === CrmAppRecordAppEventsDocument)
    .flatMap(([, variables]) => (variables as { events: ProductEventPayload[] }).events);
const touch = (pageX: number, pageY: number) =>
  ({ nativeEvent: { pageX, pageY } }) as GestureResponderEvent;

let stop: () => void = () => undefined;

beforeAll(async () => {
  store.clear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type, handler) => {
    if (type === 'change') appState = handler as (state: AppStateStatus) => void;
    return { remove: jest.fn() };
  });
  request.mockImplementation(async (document) => {
    if (document === CrmAppClickstreamClientConfigDocument) {
      return {
        clickstreamClientConfig: clickstreamConfig({
          features: ['heatmap_collection', 'form_metadata'],
        }),
      } as never;
    }
    return { recordAppEvents: 1 } as never;
  });
  useAuthStore.setState({ status: 'signedIn', user: { user_id: 'staff-1', roles: ['CRM'] } });
  stop = analytics.startProductAnalytics();
  await flush();
  await flush();
});

afterAll(() => stop());

describe('usage analytics in the CRM app', () => {
  it('loads the runtime config for this CRM platform and follows the signed-in person', () => {
    expect(request).toHaveBeenCalledWith(CrmAppClickstreamClientConfigDocument, {
      platform: CRM_PLATFORM,
      app_version: expect.any(String),
    });
    expect(useAnalyticsConsentStore.getState().userId).toBe('staff-1');
    expect(mockCapture.sync).toHaveBeenCalled();
  });

  it('collects nothing before the notice is acknowledged', async () => {
    mockRoute.name = 'Leads';
    analytics.trackCurrentScreen();
    analytics.trackProductEvent('crm_lead_viewed', {
      micro: { entity_type: 'VENUE_LEAD', entity_id: 'v1' },
    });
    appState?.('background');
    await flush();
    expect(sentEvents()).toEqual([]);
  });

  it('collects screens, presses with their position, form metadata and render errors once acknowledged', async () => {
    appState?.('active');
    await useAnalyticsConsentStore.getState().acknowledge();
    mockRoute.name = 'LeadDetail';
    analytics.trackCurrentScreen();
    analytics.rootTouchHandlers.onTouchStart(touch(0, 0));
    analytics.trackPress({ id: 'lead-edit', name: 'Edit', type: 'button' });
    analytics.rootTouchHandlers.onTouchEnd(touch(0, 0));
    analytics.rootTouchHandlers.onTouchCancel();
    analytics.trackFormField('focus', 'lead_status');
    analytics.trackFormField('blur', 'lead_status', true);
    analytics.trackFormField('invalid', 'email');
    analytics.trackFormField('invalid', 'email');
    analytics.trackFormField('invalid', 'email');
    analytics.reportRenderError(new RangeError('Cannot read the lead of Ravi'));
    appState?.('background');
    await flush();
    const events = sentEvents();
    expect(events.find((event) => event.event_name === 'screen_view')).toMatchObject({
      platform: CRM_PLATFORM,
      screen_name: 'LeadDetail',
    });
    expect(events.find((event) => event.event_name === 'element_click')).toMatchObject({
      element_id: 'lead-edit',
      x: 0,
      y: 0,
    });
    expect(events.map((event) => event.event_name)).toEqual(
      expect.arrayContaining([
        'field_focused',
        'field_blurred',
        'validation_failed',
        'repeated_validation_failure',
        'render_error',
      ]),
    );
    expect(JSON.stringify(events)).not.toContain('Ravi');
    expect(analytics.clickstreamFeature('form_metadata')).toBe(true);
    expect(mockCapture.leaveScreen).toHaveBeenCalled();
    expect(mockCapture.background).toHaveBeenCalled();
  });

  it('turning analytics off in Settings deletes what waits on the phone and stops capture', async () => {
    mockCapture.sync.mockClear();
    await useAnalyticsConsentStore.getState().setOptedOut(true);
    expect(clearStoredQueue).toHaveBeenCalledTimes(1);
    expect(mockCapture.sync).toHaveBeenCalledTimes(1);
    // Turning it back on resumes capture without deleting anything.
    await useAnalyticsConsentStore.getState().setOptedOut(false);
    expect(clearStoredQueue).toHaveBeenCalledTimes(1);
    expect(mockCapture.sync).toHaveBeenCalledTimes(2);
  });

  it('signing out turns analytics off with the person', () => {
    useAuthStore.setState({ status: 'signedOut', user: null });
    expect(useAnalyticsConsentStore.getState().userId).toBeNull();
    analytics.trackFormField('focus', 'ignored');
    expect(analytics.registerTrackedView).toBe(mockCapture.exposure.register);
    expect(analytics.unregisterTrackedView).toBe(mockCapture.exposure.unregister);
    expect(analytics.scheduleExposureMeasure).toBe(mockCapture.exposure.schedule);
  });
});
