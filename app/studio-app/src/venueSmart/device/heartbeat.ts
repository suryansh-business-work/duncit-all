import { logs } from '@duncit/logs';
import { VENUE_DEVICE_SESSION_ENDED } from '@duncit/utils';

import type { VenueDeviceHeartbeatMutation } from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';
import { errorCode } from '@/utils/errors';

import { asDeviceRole } from './deviceInfo';
import { useDeviceSessionStore, type DeviceRefresh } from './deviceSession.store';
import { VenueDeviceHeartbeatDocument } from './queries';

type Beat = VenueDeviceHeartbeatMutation['heartbeatVenueDevice'];

/** What changed on the server: the job and name, and a fresh session when one came back. */
function refreshOf(beat: Beat): DeviceRefresh {
  const patch: DeviceRefresh = { deviceName: beat.device.name };
  // A job this build does not know yet keeps the one it has: the server still decides what it may do.
  const role = asDeviceRole(beat.device.role);
  if (role) patch.role = role;
  if (beat.device_session && beat.expires_at) {
    patch.token = beat.device_session;
    patch.expiresAt = beat.expires_at;
  }
  return patch;
}

/**
 * One heartbeat for the paired device. Keeps a fresh session when the server
 * hands one out and follows the job the owner set. A session the server ended
 * is forgotten (the start screen then says so); any other failure keeps the
 * session for the next beat and is logged by its code only.
 */
export async function sendHeartbeat(): Promise<void> {
  const token = useDeviceSessionStore.getState().session?.token;
  if (!token) return;
  try {
    const data = await graphqlRequest(VenueDeviceHeartbeatDocument, { deviceSession: token });
    const beat = data.heartbeatVenueDevice;
    await useDeviceSessionStore.getState().refresh(token, refreshOf(beat), beat.server_time);
  } catch (error: unknown) {
    // Unpaired (or paired again) while the beat was out: its answer is about a session that is gone.
    if (useDeviceSessionStore.getState().session?.token !== token) return;
    const code = errorCode(error);
    if (code === VENUE_DEVICE_SESSION_ENDED) {
      await useDeviceSessionStore.getState().forget(true);
      return;
    }
    useDeviceSessionStore.getState().unreachable();
    logs.mobileApp.warn('venue-device', 'heartbeat', { code });
  }
}
