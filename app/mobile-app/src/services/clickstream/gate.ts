import { Dimensions, PixelRatio, Platform } from 'react-native';
import Constants from 'expo-constants';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import {
  createClickstreamGate,
  createConfigRefresher,
  type ClickstreamClientConfig,
  type ClickstreamMicro,
  type ProductPlatform,
} from '@duncit/user-core';
import { logs } from '@duncit/logs';

import { ClickstreamClientConfigDocument } from '@/graphql/product-analytics';
import { deviceModel } from '@/services/device';
import { graphqlRequest } from '@/services/graphql.client';
import { appVersion } from '@/utils/app-version';

/**
 * The member app's clickstream runtime switches: one gate per process, kept
 * fresh from the server's `clickstreamClientConfig` (every `refresh_seconds`,
 * and at once when the app comes back to the front). Every capture in
 * services/clickstream asks it first, so a switch turned off in Analytics
 * stops collection on the phone too. Twin of mWeb's app/clickstream/gate.ts.
 */

export const CLICKSTREAM_PLATFORM: ProductPlatform =
  Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';

export const clickstreamGate = createClickstreamGate();

const refresher = createConfigRefresher({
  gate: clickstreamGate,
  load: async (): Promise<ClickstreamClientConfig> => {
    const { clickstreamClientConfig } = await graphqlRequest(
      ClickstreamClientConfigDocument,
      { platform: CLICKSTREAM_PLATFORM, app_version: appVersion() },
      { auth: true },
    );
    return clickstreamClientConfig;
  },
  // Collection keeps the last config (or the legacy events) meanwhile; nothing for the member to see.
  onError: (error) => logs.mobileApp.warn('clickstream', 'config', { error }),
});

export const refreshClickstreamConfig = (): Promise<void> => refresher.refresh();
export const stopClickstreamConfig = (): void => refresher.stop();

type NetworkType = NonNullable<ClickstreamMicro['network_type']>;

let network: NetworkType = 'unknown';

/** NetInfo's answer in the clickstream's words. */
export function networkTypeOf(state: Pick<NetInfoState, 'type' | 'isConnected'>): NetworkType {
  // Read as text: NetInfo's enum object is not there on every runtime (the test runner's stub).
  const type: string = state.type;
  if (state.isConnected === false || type === 'none') return 'offline';
  if (type === 'wifi' || type === 'cellular' || type === 'ethernet') return type;
  return 'unknown';
}

/** Keeps the network type current; returns the unsubscribe. */
export function watchNetwork(): () => void {
  return NetInfo.addEventListener((state) => {
    network = networkTypeOf(state);
  });
}

export const currentNetwork = (): NetworkType => network;

/** The store build number (iOS buildNumber, Android versionCode); '' on the web build. */
export function buildNumber(): string {
  const expo = Constants.expoConfig;
  if (Platform.OS === 'ios') return expo?.ios?.buildNumber ?? '';
  if (Platform.OS === 'android') return String(expo?.android?.versionCode ?? '');
  return '';
}

/** What the app knows about the device right now, added to every event. */
export function deviceFields(): ClickstreamMicro {
  const view = Dimensions.get('window');
  const screen = Dimensions.get('screen');
  return {
    viewport_w: Math.round(view.width),
    viewport_h: Math.round(view.height),
    screen_w: Math.round(screen.width),
    screen_h: Math.round(screen.height),
    pixel_ratio: Math.round(PixelRatio.get() * 100) / 100,
    orientation: view.width > view.height ? 'landscape' : 'portrait',
    build_number: buildNumber(),
    device_model: deviceModel().slice(0, 80),
    // The tracker drops it unless Network Metadata is on.
    network_type: network,
  };
}
