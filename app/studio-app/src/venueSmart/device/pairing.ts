import { OTP_6 } from '@duncit/regex';
import { VENUE_PAIRING_CODE_INVALID, VENUE_PAIRING_LOCKED } from '@duncit/utils';
import { z } from 'zod';

import type { VenueDevicePairingPreviewQuery } from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';
import { errorCode } from '@/utils/errors';

import { asDeviceRole, pairingDevice } from './deviceInfo';
import type { DeviceSession } from './deviceSession';
import {
  VenueDeviceAcceptPairingDocument,
  VenueDeviceDeclinePairingDocument,
  VenueDevicePairingPreviewDocument,
} from './queries';

export type PairingPreview = VenueDevicePairingPreviewQuery['previewVenuePairing'];

/** The code form: exactly six digits (the field keeps digits only). */
export const pairingFormSchema = (message: string) =>
  z.object({ code: z.string().regex(OTP_6, { error: message }) });

export type PairingFormValues = z.infer<ReturnType<typeof pairingFormSchema>>;

/** What the code would join, to show before the device accepts it. */
export async function previewPairing(code: string): Promise<PairingPreview> {
  const data = await graphqlRequest(VenueDevicePairingPreviewDocument, { code });
  return data.previewVenuePairing;
}

/** Thrown when the server hands out a job this build does not know yet: update the app. */
export class UnknownDeviceRoleError extends Error {
  constructor() {
    super('Unknown venue device role');
    this.name = 'UnknownDeviceRoleError';
  }
}

/** Join with the code (single use) and answer the session this device keeps. */
export async function acceptPairing(code: string, preview: PairingPreview): Promise<DeviceSession> {
  const { acceptVenuePairing: joined } = await graphqlRequest(VenueDeviceAcceptPairingDocument, {
    code,
    device: pairingDevice(),
  });
  const role = asDeviceRole(joined.device.role);
  if (!role) throw new UnknownDeviceRoleError();
  return {
    token: joined.device_session,
    expiresAt: joined.expires_at,
    deviceId: joined.device.id,
    deviceName: joined.device.name,
    role,
    venueId: preview.venue_id,
    venueName: preview.venue_name,
  };
}

export async function declinePairing(code: string): Promise<void> {
  await graphqlRequest(VenueDeviceDeclinePairingDocument, { code });
}

/** The plain sentence for a failed pairing step: a dead code, too many tries, or no connection. */
export function pairingErrorKey(error: unknown): string {
  const code = errorCode(error);
  if (code === VENUE_PAIRING_CODE_INVALID) return 'venueSmart.device.pair.invalid';
  if (code === VENUE_PAIRING_LOCKED) return 'venueSmart.device.pair.locked';
  return 'venueSmart.device.pair.failed';
}
