import { VenueDeviceRole } from '@/generated/graphql/graphql';

import type { DeviceSession } from '../deviceSession';
import type { PairingPreview } from '../pairing';

/** What code 123456 joins: the counter tablet of Blue Cup Cafe. */
export const PREVIEW: PairingPreview = {
  venue_id: 'v1',
  venue_name: 'Blue Cup Cafe',
  location: '12 Hazratganj, Lucknow',
  role: VenueDeviceRole.Register,
  device_name: 'Counter tablet',
};

export const JOINED = {
  device_session: 'sess-1',
  expires_at: '2027-06-01T00:00:00.000Z',
  device: { id: 'd1', name: 'Counter tablet', role: VenueDeviceRole.Register },
};

export const SESSION: DeviceSession = {
  token: 'sess-1',
  expiresAt: '2027-06-01T00:00:00.000Z',
  deviceId: 'd1',
  deviceName: 'Counter tablet',
  role: 'REGISTER',
  venueId: 'v1',
  venueName: 'Blue Cup Cafe',
};
