import { Dimensions, PixelRatio, Platform } from 'react-native';
import Constants from 'expo-constants';
import {
  createClickstreamGate,
  createConfigRefresher,
  type ClickstreamClientConfig,
  type ClickstreamMicro,
  type ProductPlatform,
} from '@duncit/user-core';
import { logs } from '@duncit/logs';

import { CrmAppClickstreamClientConfigDocument } from '@/graphql/productAnalytics';
import { appVersion } from '@/services/feedback';
import { gqlRequest } from '@/services/graphql.client';

/**
 * The CRM app's clickstream runtime switches (platform crm_android /
 * crm_ios): one gate per process, kept fresh from the server's
 * `clickstreamClientConfig` every `refresh_seconds` and whenever the app comes
 * back to the front. The sensitive CRM screens (dialer, calls, WhatsApp, the
 * agent, sign-in) are excluded there. Twin of the member app's gate.
 */

export const CLICKSTREAM_PLATFORM: ProductPlatform =
  Platform.OS === 'ios' ? 'crm_ios' : 'crm_android';

export const clickstreamGate = createClickstreamGate();

const refresher = createConfigRefresher({
  gate: clickstreamGate,
  load: async (): Promise<ClickstreamClientConfig> => {
    const { clickstreamClientConfig } = await gqlRequest(CrmAppClickstreamClientConfigDocument, {
      platform: CLICKSTREAM_PLATFORM,
      app_version: appVersion(),
    });
    return clickstreamClientConfig;
  },
  // Collection keeps the last config (or the legacy events) meanwhile; nothing for the person to see.
  onError: (error) => logs.crmApp.warn('crm-app/clickstream', 'config', { error }),
});

export const refreshClickstreamConfig = (): Promise<void> => refresher.refresh();
export const stopClickstreamConfig = (): void => refresher.stop();

type NetworkType = NonNullable<ClickstreamMicro['network_type']>;

interface NetInfoModule {
  addEventListener: (
    listener: (state: { type: string; isConnected: boolean | null }) => void,
  ) => () => void;
}

let network: NetworkType = 'unknown';

/** NetInfo's answer in the clickstream's words. */
export function networkTypeOf(state: { type: string; isConnected: boolean | null }): NetworkType {
  if (state.isConnected === false || state.type === 'none') return 'offline';
  if (state.type === 'wifi' || state.type === 'cellular' || state.type === 'ethernet')
    return state.type;
  return 'unknown';
}

/** NetInfo, when this build has its native module (an older APK does not). */
function netInfo(): NetInfoModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- optional native module, absent on older builds
    const module = require('@react-native-community/netinfo') as { default: NetInfoModule };
    return module.default;
  } catch (error) {
    logs.crmApp.warn('crm-app/clickstream', 'netinfo', { error });
    return null;
  }
}

/** Keeps the network type current; returns the unsubscribe. */
export function watchNetwork(): () => void {
  const info = netInfo();
  if (!info) return () => undefined;
  return info.addEventListener((state) => {
    network = networkTypeOf(state);
  });
}

export const currentNetwork = (): NetworkType => network;

/** The handset model (Android's Platform constants; iOS reports none without a native module). */
function deviceModel(): string {
  const constants = Platform.constants as unknown as Record<string, unknown> | undefined;
  const model = constants?.Model ?? constants?.Brand;
  return typeof model === 'string' ? model.slice(0, 80) : '';
}

/** The store build number (Android versionCode, iOS buildNumber). */
function buildNumber(): string {
  const expo = Constants.expoConfig;
  if (Platform.OS === 'ios') return expo?.ios?.buildNumber ?? '';
  return String(expo?.android?.versionCode ?? '');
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
    device_model: deviceModel(),
    // The tracker drops it unless Network Metadata is on.
    network_type: network,
  };
}
