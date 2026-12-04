import { Platform } from 'react-native';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';

import { graphqlRequest } from '@/services/graphql.client';
import { clickstreamConfig } from '@/utils/clickstream-fixture';
import {
  buildNumber,
  clickstreamGate,
  currentNetwork,
  deviceFields,
  networkTypeOf,
  refreshClickstreamConfig,
  stopClickstreamConfig,
  watchNetwork,
} from '../clickstream/gate';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/services/device', () => ({ deviceModel: () => 'Pixel 9' }));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: { version: '1.87.0', ios: { buildNumber: '1300' }, android: { versionCode: 1301 } },
  },
}));

const request = jest.mocked(graphqlRequest);
const net = (type: string, isConnected: boolean | null) =>
  ({ type, isConnected }) as Pick<NetInfoState, 'type' | 'isConnected'>;
const originalOS = Platform.OS;
const setOS = (os: string) =>
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });

afterEach(() => {
  setOS(originalOS);
  stopClickstreamConfig();
});

describe('the runtime config', () => {
  it('loads the config for this platform and version as the signed-in person, and the gate applies it', async () => {
    request.mockResolvedValueOnce({
      clickstreamClientConfig: clickstreamConfig({ version: 9, features: ['scroll'] }),
    });
    await refreshClickstreamConfig();
    expect(request).toHaveBeenCalledWith(
      expect.anything(),
      { platform: 'ios', app_version: '1.87.0' },
      { auth: true },
    );
    expect(clickstreamGate.version()).toBe(9);
    expect(clickstreamGate.feature('scroll')).toBe(true);
  });

  it('keeps the last config when a refresh fails', async () => {
    request.mockRejectedValueOnce(new Error('offline'));
    await expect(refreshClickstreamConfig()).resolves.toBeUndefined();
    expect(clickstreamGate.version()).toBe(9);
  });
});

describe('the network', () => {
  it('names NetInfo’s answer in the clickstream’s words', () => {
    expect(networkTypeOf(net('wifi', true))).toBe('wifi');
    expect(networkTypeOf(net('cellular', true))).toBe('cellular');
    expect(networkTypeOf(net('ethernet', true))).toBe('ethernet');
    expect(networkTypeOf(net('bluetooth', true))).toBe('unknown');
    expect(networkTypeOf(net('none', null))).toBe('offline');
    expect(networkTypeOf(net('wifi', false))).toBe('offline');
  });

  it('keeps the current type from NetInfo’s updates', () => {
    let listener: ((state: Pick<NetInfoState, 'type' | 'isConnected'>) => void) | undefined;
    const unsubscribe = jest.fn();
    jest.mocked(NetInfo.addEventListener).mockImplementationOnce((next) => {
      listener = next as typeof listener;
      return unsubscribe;
    });
    const stop = watchNetwork();
    listener?.(net('cellular', true));
    expect(currentNetwork()).toBe('cellular');
    stop();
    expect(unsubscribe).toHaveBeenCalled();
  });
});

describe('the device', () => {
  it('reads the store build number per platform', () => {
    setOS('ios');
    expect(buildNumber()).toBe('1300');
    setOS('android');
    expect(buildNumber()).toBe('1301');
    setOS('web');
    expect(buildNumber()).toBe('');
  });

  it('describes the window, screen, density, orientation, build, model and network', () => {
    setOS('ios');
    const fields = deviceFields();
    expect(fields).toEqual({
      viewport_w: expect.any(Number),
      viewport_h: expect.any(Number),
      screen_w: expect.any(Number),
      screen_h: expect.any(Number),
      pixel_ratio: expect.any(Number),
      orientation: (fields.viewport_w ?? 0) > (fields.viewport_h ?? 0) ? 'landscape' : 'portrait',
      build_number: '1300',
      device_model: 'Pixel 9',
      network_type: currentNetwork(),
    });
  });
});
