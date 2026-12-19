import { signToken } from '@test/harness';
import { venueCameraResolvers } from '@modules/venues/venueCamera/venueCamera.resolver';
import { pairDevice, type SmartVenue } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import type { LiveCaller } from '../venueLive.access';

/** What the live view suites share: a camera on its own paired phone, and who is calling. */

export async function cameraPhone(venue: SmartVenue, name = 'Front door') {
  const phone = await pairDevice(venue, 'CAMERA', `${name} phone`);
  const input = { venue_id: venue.venueId, name, kind: 'PHONE', purpose: 'ENTRY', capture_device_id: phone.deviceId };
  const camera = await venueCameraResolvers.Mutation.saveVenueCameraSource({}, { input: input as never }, venue.owner);
  return { ...phone, cameraId: camera.id };
}

export const removeCamera = (venue: SmartVenue, cameraId: string) =>
  venueCameraResolvers.Mutation.deleteVenueCameraSource({}, { id: cameraId }, venue.owner);

export const person = (ctx: SmartVenue['owner']): LiveCaller => ({ user: ctx.user, deviceSession: null });
export const onDevice = (deviceSession: string): LiveCaller => ({ user: null, deviceSession });
export const ownerToken = (venue: SmartVenue) => signToken({ id: venue.ownerId, roles: ['USER'] });
