import { gql, type TypedDocumentNode } from '@apollo/client';
import {
  createClickstreamGate,
  createConfigRefresher,
  type ClickstreamClientConfig,
  type ClickstreamMicro,
} from '@duncit/user-core';
import { logs } from '@duncit/logs';
import { apolloClient } from '../../apollo';

/**
 * mWeb's clickstream runtime switches: one gate per tab, kept fresh from the
 * server's `clickstreamClientConfig`. Every capture in app/clickstream asks it
 * first, so a switch turned off in Analytics stops collection in this tab
 * within its refresh period — and at once when the tab comes back to the front.
 */

export const CLICKSTREAM_CLIENT_CONFIG: TypedDocumentNode<{ clickstreamClientConfig: ClickstreamClientConfig }, { platform: string; app_version: string }> = gql`
  query ClickstreamClientConfig($platform: String!, $app_version: String) {
    clickstreamClientConfig(platform: $platform, app_version: $app_version) {
      version
      enabled
      features
      sensitive_features
      disabled_events
      unsampled_events
      excluded_screens
      excluded_components
      screen_rules { screen all_off events_off record }
      component_rules { component all_off events_off }
      sample_rate
      replay_sample_rate
      batch_size
      flush_interval_ms
      max_queue
      max_events_per_session
      max_payload_bytes
      slow_api_ms
      refresh_seconds
      expires_at
      recording { fps resolution_scale max_duration_seconds max_bytes upload_max_bytes wifi_only min_battery_pct error_triggered }
    }
  }
`;

export const clickstreamGate = createClickstreamGate();

const refresher = createConfigRefresher({
  gate: clickstreamGate,
  load: async () => {
    const result = await apolloClient.query({
      query: CLICKSTREAM_CLIENT_CONFIG,
      variables: { platform: 'mweb', app_version: __APP_VERSION__ },
      fetchPolicy: 'network-only',
    });
    if (!result.data) throw new Error('CLICKSTREAM_CONFIG_EMPTY');
    return result.data.clickstreamClientConfig;
  },
  // Collection keeps the last config (or the legacy events) meanwhile; nothing for the visitor to see.
  onError: (error) => logs.mWeb.warn('clickstream', 'config', { error, msg: 'Clickstream config refresh failed' }),
});

export const refreshClickstreamConfig = () => refresher.refresh();
export const stopClickstreamConfig = () => refresher.stop();

type NetworkInformation = { type?: string; effectiveType?: string };

function networkType(): ClickstreamMicro['network_type'] {
  const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;
  if (!navigator.onLine) return 'offline';
  if (connection?.type === 'wifi' || connection?.type === 'ethernet') return connection.type;
  if (connection?.type === 'cellular' || connection?.effectiveType?.endsWith('g')) return 'cellular';
  return 'unknown';
}

/** The browser family, coarse: enough to tell rendering engines apart, never a fingerprint. */
export function browserFamily(userAgent: string): string {
  if (userAgent.includes('Edg/')) return 'edge';
  if (userAgent.includes('OPR/')) return 'opera';
  if (userAgent.includes('SamsungBrowser/')) return 'samsung';
  if (userAgent.includes('CriOS/') || userAgent.includes('Chrome/')) return 'chrome';
  if (userAgent.includes('FxiOS/') || userAgent.includes('Firefox/')) return 'firefox';
  if (userAgent.includes('Safari/')) return 'safari';
  return 'other';
}

/** What this tab knows about the device right now — added to every event. */
export function deviceFields(): ClickstreamMicro {
  const width = globalThis.window.innerWidth;
  const height = globalThis.window.innerHeight;
  return {
    viewport_w: width,
    viewport_h: height,
    screen_w: globalThis.screen?.width,
    screen_h: globalThis.screen?.height,
    pixel_ratio: Math.round((globalThis.window.devicePixelRatio || 1) * 100) / 100,
    orientation: width > height ? 'landscape' : 'portrait',
    browser: browserFamily(navigator.userAgent),
    build_number: __APP_VERSION__,
    network_type: networkType(),
  };
}
