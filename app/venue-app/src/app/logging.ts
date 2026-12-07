import { Platform } from 'react-native';
import { configureLogs, detectEnvironment, httpTransport } from '@duncit/logs';

import { config } from '@/constants/config';
import { cachedDuid, logClientInfo } from '@/services/device';
import { useAuthStore } from '@/stores/auth.store';

/** The API host, or undefined while the configured origin is not a URL. */
export function apiHost(apiUrl: string): string | undefined {
  try {
    return new URL(apiUrl).host;
  } catch {
    return undefined;
  }
}

/** The OS a log line is filed under in the telemetry Bugs view. */
export const logOs = (os: string): 'ios' | 'android' | 'web' =>
  os === 'ios' || os === 'android' ? os : 'web';

/**
 * Ships Venue Studio's structured logs to the same /logs ingest as the member
 * app, signed with the account and device, so a venue owner's crash lands in
 * the same Bugs view, under the same environment, as everybody else's.
 */
export function startVenueAppLogs(): void {
  const { apiUrl } = config;
  const transport = httpTransport(`${apiUrl}/logs`, {
    getToken: () => useAuthStore.getState().token,
    getDeviceId: cachedDuid,
  });
  configureLogs(transport, {
    platform: 'native',
    os: logOs(Platform.OS),
    environment: detectEnvironment(apiUrl),
    url: () => apiUrl,
    host: () => apiHost(apiUrl),
    client: logClientInfo,
  });
}
