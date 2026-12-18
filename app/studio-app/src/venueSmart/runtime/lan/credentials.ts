import { logs } from '@duncit/logs';

import { getItem, removeItem, setItem } from '@/services/secure-storage';

import type { CameraCredentials } from './rtsp';

/**
 * A network camera's username and password live ONLY on the phone that opens
 * it, in the OS secure store (Keychain / Keystore), one entry per address.
 * They are never logged, never shown again and never sent to Duncit.
 */

/** The secure-store key for one camera address (letters, digits, dot, dash and underscore only). */
export const credentialKeyOf = (host: string, port: number): string =>
  `venue-smart-camera.${host.split(':').join('_')}_${port}`;

function isCredentials(value: unknown): value is CameraCredentials {
  return (
    typeof value === 'object' &&
    value !== null &&
    'username' in value &&
    typeof value.username === 'string' &&
    'password' in value &&
    typeof value.password === 'string'
  );
}

export async function readCameraCredentials(
  host: string,
  port: number,
): Promise<CameraCredentials | null> {
  try {
    const text = await getItem(credentialKeyOf(host, port));
    if (!text) return null;
    const value: unknown = JSON.parse(text);
    return isCredentials(value) ? { username: value.username, password: value.password } : null;
  } catch (error) {
    logs.mobileApp.warn('venue-smart', 'cameraSignInRead', {
      name: error instanceof Error ? error.name : 'unknown',
    });
    return null;
  }
}

export async function saveCameraCredentials(
  host: string,
  port: number,
  credentials: CameraCredentials,
): Promise<void> {
  await setItem(credentialKeyOf(host, port), JSON.stringify(credentials));
}

export async function forgetCameraCredentials(host: string, port: number): Promise<void> {
  await removeItem(credentialKeyOf(host, port));
}
