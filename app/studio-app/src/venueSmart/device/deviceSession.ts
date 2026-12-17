import { z } from 'zod';
import { VENUE_DEVICE_ROLES, type VenueDeviceRole } from '@duncit/utils';

import { getItem, removeItem, setItem } from '@/services/secure-storage';

/** Where the paired device's session lives: the OS secure store (Keychain / Keystore). */
export const DEVICE_SESSION_KEY = 'duncit.venue.device';

const roleSchema = z.custom<VenueDeviceRole>(
  (value) => typeof value === 'string' && (VENUE_DEVICE_ROLES as readonly string[]).includes(value),
);

/** What a paired device keeps: its session, the job the owner gave it and the venue it serves. */
export const deviceSessionSchema = z.object({
  token: z.string().min(1),
  expiresAt: z.string(),
  deviceId: z.string().min(1),
  deviceName: z.string(),
  role: roleSchema,
  venueId: z.string().min(1),
  venueName: z.string(),
});

export type DeviceSession = z.infer<typeof deviceSessionSchema>;

/** The saved text as JSON; damaged text reads as nothing (the schema then refuses it). */
function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * The saved session, or null when there is none. A saved value that no longer
 * reads as a session (an older shape, a damaged write) is removed, so the
 * device simply starts at the pairing screen again.
 */
export async function loadDeviceSession(): Promise<DeviceSession | null> {
  const raw = await getItem(DEVICE_SESSION_KEY);
  if (!raw) return null;
  const parsed = deviceSessionSchema.safeParse(parseJson(raw));
  if (parsed.success) return parsed.data;
  await removeItem(DEVICE_SESSION_KEY);
  return null;
}

export function saveDeviceSession(session: DeviceSession): Promise<void> {
  return setItem(DEVICE_SESSION_KEY, JSON.stringify(session));
}

export function clearDeviceSession(): Promise<void> {
  return removeItem(DEVICE_SESSION_KEY);
}
