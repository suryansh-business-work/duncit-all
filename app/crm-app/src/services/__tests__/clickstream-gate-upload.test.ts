import { Platform } from 'react-native';

import { clickstreamConfig } from '@/test-clickstream-fixture';
import { uploadRecordingBatch, uploadReplayChunk } from '../clickstream/upload';

jest.mock('@/services/graphql.client', () => ({
  gqlRequest: jest.fn(),
  clientHeaders: jest.fn(async () => ({
    Authorization: 'Bearer t',
    'x-duid': 'd1',
    'x-consent': 'analytics',
  })),
}));
jest.mock('@/stores/workspace.store', () => ({
  activeApiUrl: jest.fn(async () => 'https://staging.server.duncit.com'),
}));
jest.mock('@/services/feedback', () => ({ appVersion: () => '1.0.0' }));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: { version: '1.0.0', ios: { buildNumber: '77' }, android: { versionCode: 5120 } },
  },
}));

type Gate = typeof import('../clickstream/gate');
const setOS = (os: string) =>
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
const originalOS = Platform.OS;

let request = jest.fn();

/** The gate module, loaded fresh with the platform and NetInfo a spec sets up (and its own GraphQL mock). */
function loadGate(netinfo?: () => unknown): Gate {
  const os = Platform.OS;
  let gate: Gate | undefined;
  if (netinfo) {
    jest.resetModules();
    jest.doMock('@react-native-community/netinfo', netinfo);
  }
  jest.isolateModules(() => {
    // The isolated registry has its own react-native: the platform the spec set goes onto that one.
    Object.defineProperty(
      jest.requireActual<typeof import('react-native')>('react-native').Platform,
      'OS',
      { value: os, configurable: true },
    );
    gate = jest.requireActual<Gate>('../clickstream/gate');
    request = jest.requireMock<{ gqlRequest: jest.Mock }>('@/services/graphql.client').gqlRequest;
  });
  if (!gate) throw new Error('gate did not load');
  return gate;
}

afterEach(() => {
  setOS(originalOS);
  jest.dontMock('@react-native-community/netinfo');
});

describe('the CRM gate', () => {
  it('names the platform crm_android or crm_ios and loads that config', async () => {
    setOS('ios');
    expect(loadGate().CLICKSTREAM_PLATFORM).toBe('crm_ios');
    setOS('android');
    const gate = loadGate();
    expect(gate.CLICKSTREAM_PLATFORM).toBe('crm_android');
    request.mockResolvedValueOnce({
      clickstreamClientConfig: clickstreamConfig({ version: 4 }),
    } as never);
    await gate.refreshClickstreamConfig();
    expect(request).toHaveBeenCalledWith(expect.anything(), {
      platform: 'crm_android',
      app_version: '1.0.0',
    });
    expect(gate.clickstreamGate.version()).toBe(4);
    request.mockRejectedValueOnce(new Error('offline'));
    await gate.refreshClickstreamConfig();
    expect(gate.clickstreamGate.version()).toBe(4);
    gate.stopClickstreamConfig();
  });

  it('follows the network through NetInfo when the build has it', () => {
    let listener: ((state: { type: string; isConnected: boolean | null }) => void) | undefined;
    const unsubscribe = jest.fn();
    const gate = loadGate(() => ({
      __esModule: true,
      default: {
        addEventListener: (next: typeof listener) => {
          listener = next;
          return unsubscribe;
        },
      },
    }));
    const stop = gate.watchNetwork();
    listener?.({ type: 'wifi', isConnected: true });
    expect(gate.currentNetwork()).toBe('wifi');
    listener?.({ type: 'none', isConnected: false });
    expect(gate.currentNetwork()).toBe('offline');
    stop();
    expect(unsubscribe).toHaveBeenCalled();
  });

  it('runs without NetInfo on an older build, the network unknown', () => {
    const gate = loadGate(() => {
      throw new Error('RNCNetInfo is null');
    });
    expect(gate.watchNetwork()()).toBeUndefined();
    expect(gate.currentNetwork()).toBe('unknown');
  });

  it('maps every NetInfo type', () => {
    const { networkTypeOf } = loadGate();
    expect(networkTypeOf({ type: 'cellular', isConnected: true })).toBe('cellular');
    expect(networkTypeOf({ type: 'ethernet', isConnected: true })).toBe('ethernet');
    expect(networkTypeOf({ type: 'vpn', isConnected: true })).toBe('unknown');
  });

  it('describes the device with its build number per platform and its model when Android reports one', () => {
    setOS('android');
    const android = loadGate().deviceFields();
    expect(android).toMatchObject({ build_number: '5120', network_type: 'unknown' });
    expect(typeof android.device_model).toBe('string');
    setOS('ios');
    expect(loadGate().deviceFields()).toMatchObject({ build_number: '77' });
  });
});

describe('the CRM uploads', () => {
  const fetchMock = jest.fn();
  beforeAll(() => {
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });
  beforeEach(() => fetchMock.mockReset());
  const body = () =>
    JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body)) as Record<
      string,
      unknown
    >;

  it('posts a replay chunk to the server this app talks to, with the client’s headers', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ stored: true, reason: null }),
    });
    const chunk = {
      session_id: 's',
      seq: 0,
      kind: 'UI_STATE' as const,
      screen: 'Leads',
      started_at: 'a',
      ended_at: 'b',
      event_count: 1,
      events: [{ t: 1 }],
    };
    await expect(uploadReplayChunk(chunk)).resolves.toEqual({ stored: true, reason: null });
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://staging.server.duncit.com/clickstream/replay',
    );
    expect((fetchMock.mock.calls[0]?.[1] as RequestInit).headers).toMatchObject({
      'x-duid': 'd1',
      'x-consent': 'analytics',
    });
    expect(body()).toMatchObject({
      kind: 'UI_STATE',
      screen: 'Leads',
      app_version: '1.0.0',
      data: '[{"t":1}]',
    });
    fetchMock.mockResolvedValueOnce({ ok: false, json: async () => ({}) });
    await expect(uploadReplayChunk(chunk)).resolves.toEqual({ stored: false, reason: 'NETWORK' });
  });

  it('posts recording frames as a sampled recording, null when refused at the door', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ stored: true, stop: false, reason: null }),
    });
    const batch = {
      recording_key: 'k-12345678',
      session_id: 's',
      screen: 'Leads',
      seq: 0,
      fps: 1,
      width: 10,
      height: 20,
      started_at: 'x',
      final: true,
      frames: [{ t_ms: 0, data_b64: 'FRAMEFRAME' }],
    };
    await expect(uploadRecordingBatch(batch)).resolves.toEqual({
      stored: true,
      stop: false,
      reason: null,
    });
    expect(body()).toMatchObject({ trigger: 'SAMPLED', final: true });
    fetchMock.mockResolvedValueOnce({ ok: false, json: async () => ({}) });
    await expect(uploadRecordingBatch(batch)).resolves.toBeNull();
  });
});
