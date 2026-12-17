import { Types } from 'mongoose';
import { z } from 'zod';
import { requireDeviceActor } from '@modules/venues/venueDevice/venueDevice.actor';
import { VenueDeviceModel } from '@modules/venues/venueDevice/venueDevice.model';
import { badInputField, idField, instantField, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { fail } from '@modules/venues/venueFood/venueFoodOrder.shared';
import { REPORT_CLOCK_SKEW_SECONDS, REPORT_MAX_AGE_HOURS, VENUE_CAMERA_LEASE_HELD, type CameraPurpose } from './venueCamera.constants';
import { assertCameraKindEnabled } from './venueCamera.flags';
import { liveLease } from './venueCamera.pub';
import { VenueCameraSourceModel } from './venueCameraSource.model';

/** What every report from a camera device checks first: who it is, which source, and that it holds the counter. */

/** A device's timestamp: not in the future beyond clock drift, not older than an offline week. */
export const reportedAt = (label: string) =>
  instantField(`Enter when it happened (${label})`).refine(
    (at) => at.getTime() <= Date.now() + REPORT_CLOCK_SKEW_SECONDS * 1000 && at.getTime() >= Date.now() - REPORT_MAX_AGE_HOURS * 3_600_000,
    { error: `The time of ${label} is outside what a device may report` }
  );

const sourceId = idField('Choose a camera');

export async function reportingSource(session: string | null | undefined, sourceRaw: unknown, purpose: CameraPurpose) {
  const actor = await requireDeviceActor(session, 'CAMERA_REPORT');
  const id = parseInput(sourceId, sourceRaw);
  const source = await VenueCameraSourceModel.findOne({ _id: new Types.ObjectId(id), venue_id: new Types.ObjectId(actor.venueId), active: true });
  if (!source) return fail('NOT_FOUND', 'Camera not found');
  await assertCameraKindEnabled(source.kind);
  if (source.purpose !== purpose) return badInputField('source_id', purpose === 'ENTRY' ? 'This camera does not count a doorway' : 'This camera does not watch tables');
  if (source.status === 'PAUSED') return fail('VENUE_CAMERA_PAUSED', 'This camera is paused');
  const now = new Date();
  const lease = liveLease(source, now);
  if (lease?.device_id.toHexString() !== actor.deviceId) return fail(VENUE_CAMERA_LEASE_HELD, 'Claim the counter of this camera first');
  const deviceId = new Types.ObjectId(actor.deviceId);
  await Promise.all([
    VenueDeviceModel.updateOne({ _id: deviceId }, { $set: { last_seen_at: now } }),
    VenueCameraSourceModel.updateOne({ _id: source._id }, { $set: { last_heartbeat_at: now, status: 'ONLINE' } }),
  ]);
  return { actor, source, deviceId };
}

export const footfallEventSchema = z.object({
  at: reportedAt('a count'),
  direction: z.enum(['IN', 'OUT'], { error: 'Choose IN or OUT' }),
});
