import { DEVICE_ONLINE_WINDOW_MINUTES, VENUE_DEVICE_GROUP, VENUE_DEVICE_POWERS } from './venueDevice.constants';
import type { IVenueDevice } from './venueDevice.model';
import { iso } from './venueSmart.shared';

type DeviceRow = Pick<
  IVenueDevice,
  '_id' | 'venue_id' | 'name' | 'role' | 'platform' | 'device_model' | 'last_seen_at' | 'revoked_at' | 'paired_by' | 'created_at'
>;

/** Seen within the online window, and not revoked. */
export const isDeviceOnline = (device: Pick<IVenueDevice, 'last_seen_at' | 'revoked_at'>, now: Date): boolean =>
  !device.revoked_at &&
  device.last_seen_at !== null &&
  now.getTime() - device.last_seen_at.getTime() <= DEVICE_ONLINE_WINDOW_MINUTES * 60_000;

/** A device as the device list and a pairing answer show it. Never its session. */
export const toDevicePub = (device: DeviceRow, now: Date) => ({
  id: device._id.toHexString(),
  venue_id: device.venue_id.toHexString(),
  name: device.name,
  role: device.role,
  group: VENUE_DEVICE_GROUP[device.role],
  platform: device.platform,
  model: device.device_model,
  online: isDeviceOnline(device, now),
  last_seen_at: iso(device.last_seen_at),
  paired_by: device.paired_by,
  permissions: VENUE_DEVICE_POWERS[device.role],
  revoked_at: iso(device.revoked_at),
  created_at: device.created_at.toISOString(),
});

export type DevicePub = ReturnType<typeof toDevicePub>;
