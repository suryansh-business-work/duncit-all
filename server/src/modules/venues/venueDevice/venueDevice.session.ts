import { GraphQLError } from 'graphql';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { DEVICE_SESSION_TTL_SECONDS, VENUE_DEVICE_SESSION_ENDED } from './venueDevice.constants';
import { VenueDeviceModel, type IVenueDevice } from './venueDevice.model';
import { derivedKey } from './venueSmart.shared';

/**
 * A paired device's session: a token naming the device, its venue, its role
 * when paired and its session version.
 *
 * Signed with a key DERIVED from the session secret, never the secret itself,
 * so `decodeAuthUser` can never read a device token as a member session. The
 * device row is read on every call: that read is what makes a revoke sign the
 * device out on its next call, and the row's role — not the token's — is the
 * one that decides what the device may do.
 */

const PURPOSE = 'venue_device_session';

const sessionSecret = () => derivedKey(PURPOSE);

interface DeviceClaims {
  purpose?: string;
  did?: string;
  vid?: string;
  role?: string;
  sv?: number;
}

export type OpenDevice = Pick<IVenueDevice, '_id' | 'venue_id' | 'name' | 'role' | 'session_version'>;

export const deviceSessionEnded = (): never => {
  throw new GraphQLError('This device has been signed out. Pair it again.', {
    extensions: { code: VENUE_DEVICE_SESSION_ENDED },
  });
};

export function signDeviceSession(device: Pick<IVenueDevice, '_id' | 'venue_id' | 'role' | 'session_version'>) {
  const claims = {
    purpose: PURPOSE,
    did: device._id.toHexString(),
    vid: device.venue_id.toHexString(),
    role: device.role,
    sv: device.session_version,
  };
  const session = jwt.sign(claims, sessionSecret(), { expiresIn: DEVICE_SESSION_TTL_SECONDS });
  return { session, expires_at: new Date(Date.now() + DEVICE_SESSION_TTL_SECONDS * 1000) };
}

function claimsOf(session: string): DeviceClaims | null {
  try {
    return jwt.verify(session, sessionSecret()) as DeviceClaims;
  } catch {
    return null;
  }
}

/** Seconds until the token expires, or 0 when it cannot be read. */
export function sessionSecondsLeft(session: string): number {
  const decoded = jwt.decode(session) as { exp?: number } | null;
  return decoded?.exp ? Math.max(0, decoded.exp - Math.floor(Date.now() / 1000)) : 0;
}

/** The device behind a session, or VENUE_DEVICE_SESSION_ENDED. */
export async function openDeviceSession(session: unknown): Promise<OpenDevice> {
  const claims = typeof session === 'string' && session ? claimsOf(session) : null;
  if (claims?.purpose !== PURPOSE || !claims.did || !Types.ObjectId.isValid(claims.did)) return deviceSessionEnded();
  const device = await VenueDeviceModel.findById(claims.did).select('venue_id name role session_version revoked_at').lean();
  if (!device || device.revoked_at || device.session_version !== claims.sv) return deviceSessionEnded();
  if (device.venue_id.toHexString() !== claims.vid) return deviceSessionEnded();
  return { _id: device._id, venue_id: device.venue_id, name: device.name, role: device.role, session_version: device.session_version };
}
