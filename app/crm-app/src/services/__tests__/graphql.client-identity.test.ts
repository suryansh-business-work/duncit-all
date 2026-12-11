import { ClientError } from 'graphql-request';
import { parse } from 'graphql';
import * as SecureStore from 'expo-secure-store';

import { onOperationTiming } from '@/services/clickstream/apiTiming';
import { resetDuidCache } from '@/services/device-id';
import { resetTokenCache, setToken } from '@/services/session';
import { useAnalyticsConsentStore } from '@/stores/analyticsConsent.store';
import { clientHeaders, gqlRequest } from '../graphql.client';

const mockRequest = jest.fn();
const mockConstruct = jest.fn();
jest.mock('graphql-request', () => {
  const actual = jest.requireActual('graphql-request');
  return {
    ...actual,
    GraphQLClient: jest.fn().mockImplementation((url: string, options: unknown) => {
      mockConstruct(url, options);
      return { request: mockRequest };
    }),
  };
});

/** What every CRM request now says about the phone: its device id, and whether usage analytics are on. */

const QUERY = parse('query LeadCard { me { user_id } }') as never;
const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const sentHeaders = () =>
  (mockConstruct.mock.calls.at(-1)?.[1] as { headers: Record<string, string> }).headers;

beforeEach(() => {
  resetTokenCache();
  resetDuidCache();
  store.clear();
  mockRequest.mockReset();
  mockConstruct.mockReset();
  useAnalyticsConsentStore.setState({ consent: null, userId: null, hydrated: false });
});

afterEach(() => onOperationTiming(null));

it('sends one lasting device id with every request, made once and kept in the secure store', async () => {
  mockRequest.mockResolvedValue({ me: null });
  await gqlRequest(QUERY);
  const first = sentHeaders()['x-duid'];
  expect(first).toMatch(/\S{8,}/);
  expect(store.get('duncit_duid')).toBe(first);
  resetDuidCache();
  await gqlRequest(QUERY);
  expect(sentHeaders()['x-duid']).toBe(first);
});

it('says analytics are off until the signed-in person acknowledged the notice, and off again after opting out', async () => {
  expect((await clientHeaders())['x-consent']).toBe('none');
  useAnalyticsConsentStore.setState({ userId: 'u1', hydrated: true });
  await useAnalyticsConsentStore.getState().acknowledge();
  expect((await clientHeaders())['x-consent']).toBe('analytics');
  await useAnalyticsConsentStore.getState().setOptedOut(true);
  expect((await clientHeaders())['x-consent']).toBe('none');
});

it('carries the token like every call, and none when asked not to', async () => {
  await setToken('tok-9');
  expect((await clientHeaders()).Authorization).toBe('Bearer tok-9');
  expect((await clientHeaders({ auth: false })).Authorization).toBeUndefined();
  expect((await clientHeaders({ token: 'other' })).Authorization).toBe('Bearer other');
});

it('leaves the device id out when the secure store cannot be read', async () => {
  jest.mocked(SecureStore.getItemAsync).mockRejectedValueOnce(new Error('locked'));
  expect((await clientHeaders({ auth: false }))['x-duid']).toBeUndefined();
});

it('times each call by its operation name for the clickstream, and marks calls that never got an answer', async () => {
  const listener = jest.fn();
  onOperationTiming(listener);
  mockRequest.mockResolvedValueOnce({ me: null });
  await gqlRequest(QUERY);
  expect(listener).toHaveBeenLastCalledWith(
    expect.objectContaining({ operation: 'LeadCard', failed: false, network: false }),
  );
  mockRequest.mockRejectedValueOnce(
    new ClientError({ status: 400, errors: [{ message: 'bad' }] } as never, { query: '' }),
  );
  await expect(gqlRequest(QUERY)).rejects.toThrow('bad');
  expect(listener).toHaveBeenLastCalledWith(
    expect.objectContaining({ failed: true, network: false }),
  );
  mockRequest.mockRejectedValue(new TypeError('Network request failed'));
  await expect(gqlRequest(QUERY)).rejects.toThrow();
  expect(listener).toHaveBeenLastCalledWith(
    expect.objectContaining({ failed: true, network: true }),
  );
});

it('names this build by its store identifier and version, for Tech > Installed versions', () => {
  jest.isolateModules(() => {
    jest.doMock('expo-constants', () => ({
      __esModule: true,
      default: {
        expoConfig: {
          version: '1.0.90',
          ios: { bundleIdentifier: 'com.duncit.crm' },
          android: { package: 'com.duncit.crm' },
        },
      },
    }));
    const { CLIENT_HEADERS } =
      jest.requireActual<typeof import('../graphql.client')>('../graphql.client');
    expect(CLIENT_HEADERS['x-duncit-app-id']).toBe('com.duncit.crm');
    expect(CLIENT_HEADERS['x-duncit-app-version']).toBe('1.0.90');
    expect(CLIENT_HEADERS['x-duncit-app']).toBe('crm-app');
  });
});
