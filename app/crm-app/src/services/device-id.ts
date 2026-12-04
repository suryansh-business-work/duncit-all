import { makeDeviceId } from '@duncit/user-core';
import { logs } from '@duncit/logs';

import { readValue, STORAGE_KEYS, writeValue } from '@/services/secure-storage';

/**
 * This install's device id (the `x-duid` header) — the same generator, shape
 * and storage key as the member app and mWeb, so the server counts a CRM phone
 * like any other device. Read once per launch; concurrent first requests share
 * the one read, so they never mint two ids.
 */

let cached: string | null = null;
let reading: Promise<string> | null = null;

async function readOrCreate(): Promise<string> {
  const existing = await readValue(STORAGE_KEYS.duid);
  if (existing) return existing;
  const fresh = makeDeviceId();
  await writeValue(STORAGE_KEYS.duid, fresh);
  return fresh;
}

export async function getDuid(): Promise<string> {
  if (cached) return cached;
  reading ??= readOrCreate()
    .then((id) => {
      cached = id;
      return id;
    })
    .catch((error: unknown) => {
      // A locked keystore: the header is left out rather than sending an id that will not last.
      logs.crmApp.warn('crm-app/device-id', 'getDuid', { error });
      reading = null;
      return '';
    });
  return reading;
}

/** Forget the in-memory id (tests). */
export function resetDuidCache(): void {
  cached = null;
  reading = null;
}
