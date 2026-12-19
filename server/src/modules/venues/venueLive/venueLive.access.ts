import { GraphQLError } from 'graphql';
import type { AuthUser, GraphQLContext } from '@context';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { sourceFor } from '@modules/venues/venueCamera/venueCamera.service';
import { VENUE_DEVICE_FORBIDDEN } from '@modules/venues/venueDevice/venueDevice.constants';
import { assertVenuePlan } from '@modules/venues/venuePlan/venuePlan.gate';
import type { VenueLiveMode, VenueLiveStopReason } from './venueLive.constants';
import { liveModeOf } from './venueLive.service';

/**
 * Who may watch a camera live, and which phone may send its pictures. Both
 * questions go through the same checks as the camera's GraphQL calls (kind
 * switched on, session good, venue and role right), then the venue's plan.
 */

/** Who opened the connection: a signed-in person, or a paired device on its session. */
export interface LiveCaller {
  user: AuthUser | null;
  deviceSession: string | null;
}

/** The camera checks read nothing of a request but who is signed in. */
const contextOf = (caller: LiveCaller) => ({ user: caller.user }) as GraphQLContext;

const refuse = (message: string): never => {
  throw new GraphQLError(message, { extensions: { code: VENUE_DEVICE_FORBIDDEN } });
};

/**
 * The venue's owner or one of its manager devices. Duncit staff can set a
 * venue's cameras up but never see through them.
 */
export async function mayWatch(caller: LiveCaller, cameraId: string): Promise<{ venueId: string; mode: VenueLiveMode }> {
  const { actor } = await sourceFor(contextOf(caller), cameraId, caller.deviceSession, 'MANAGE_CAMERAS');
  if (actor.staff) return refuse('Only the venue can watch its cameras');
  await assertVenuePlan(actor.venueId, VENUE_SMART_FLAG.PHONE_CAMERAS);
  return { venueId: actor.venueId, mode: await liveModeOf(actor.venueId) };
}

/** The phone that films this camera, or the device that runs it. */
export async function mayPublish(caller: LiveCaller, cameraId: string): Promise<void> {
  if (!caller.deviceSession) return refuse('Only a paired device runs a camera');
  const { actor } = await sourceFor(contextOf(caller), cameraId, caller.deviceSession, 'CAMERA_REPORT');
  await assertVenuePlan(actor.venueId, VENUE_SMART_FLAG.PHONE_CAMERAS);
}

/** What a refusal means to the screen: the camera is gone, or this caller may not. */
export const stopReasonOf = (error: unknown): VenueLiveStopReason =>
  error instanceof GraphQLError && error.extensions.code === 'NOT_FOUND' ? 'gone' : 'refused';
