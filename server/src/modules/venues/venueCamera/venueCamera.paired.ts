import type { Types } from 'mongoose';
import type { z } from 'zod';
import { assertFeatureEnabled } from '@modules/platform/settings/featureFlag.gate';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { isDuplicateKey } from '@modules/venues/venueDevice/venueSmart.shared';
import { assertVenuePlan } from '@modules/venues/venuePlan/venuePlan.gate';
import { logs } from '@observability/log';
import { CAMERA_LOG, type CameraPurpose } from './venueCamera.constants';
import { assertCameraKindEnabled } from './venueCamera.flags';
import type { pairedCameraSchema } from './venueCamera.validate';
import { VenueCameraSourceModel, type CountingLine } from './venueCameraSource.model';

/**
 * A camera set up together with its phone: the pairing code says what the
 * camera is, and the camera exists the moment the phone joins. The owner no
 * longer pairs a phone, adds a camera and then picks the phone for it.
 */

export type PairedCamera = z.output<typeof pairedCameraSchema>;

/**
 * A line across the middle of the picture, inside being the near side: a phone
 * standing in the venue and looking at its door. Counting starts at once, and
 * the owner moves the line when the door looks different.
 */
export const FIRST_COUNTING_LINE: CountingLine = { x1: 0.05, y1: 0.55, x2: 0.95, y2: 0.55, in_side: 'RIGHT' };

const countingFlag = (purpose: CameraPurpose) => (purpose === 'ENTRY' ? VENUE_SMART_FLAG.FOOTFALL : VENUE_SMART_FLAG.TABLE_MONITORING);

/** Refuse before a code is handed out for a camera the venue could not use. */
export async function assertPairedCameraAllowed(venueId: string, camera: PairedCamera): Promise<void> {
  await assertCameraKindEnabled('PHONE');
  await assertFeatureEnabled(countingFlag(camera.purpose));
  await assertVenuePlan(venueId, VENUE_SMART_FLAG.PHONE_CAMERAS);
}

/** The camera of a phone that has just joined. A door's first camera becomes the one its visitor numbers come from. */
export async function addPairedCamera(venueId: Types.ObjectId, deviceId: Types.ObjectId, camera: PairedCamera): Promise<void> {
  const isDoor = camera.purpose === 'ENTRY';
  // The same rule as the add form: a door with no name of its own goes by its camera's.
  const area = camera.area || (isDoor ? camera.name : '');
  const areaKey = area.toLowerCase();
  const fields = {
    venue_id: venueId,
    name: camera.name,
    area,
    area_key: areaKey,
    kind: 'PHONE',
    purpose: camera.purpose,
    capture_device_id: deviceId,
    processor_device_id: deviceId,
    counting_line: isDoor ? FIRST_COUNTING_LINE : null,
  };
  const first = isDoor && !(await VenueCameraSourceModel.exists({ venue_id: venueId, area_key: areaKey, primary_entry: true }));
  const add = (main: boolean) => VenueCameraSourceModel.create({ ...fields, is_primary: main, primary_entry: main });
  let saved;
  try {
    saved = await add(first);
  } catch (error) {
    // Another phone became this door's main camera in the same moment: this one is its second.
    if (!isDuplicateKey(error)) throw error;
    saved = await add(false);
  }
  logs.server.info(CAMERA_LOG, 'source-added', { venueId: venueId.toHexString(), sourceId: saved._id.toHexString(), kind: 'PHONE', by: 'PAIRING' });
}
