import { VenueDeviceRole } from '@/generated/graphql/graphql';

/** A counter tablet that is online now. */
export const COUNTER = {
  id: 'd1',
  name: 'Front counter',
  role: VenueDeviceRole.Register,
  online: true,
  last_seen_at: '2026-12-17T10:00:00Z',
};

/** A kitchen tablet never seen since pairing. */
export const KITCHEN = {
  id: 'd2',
  name: 'Kitchen tab',
  role: VenueDeviceRole.Kitchen,
  online: false,
  last_seen_at: null,
};

/** A camera phone last seen this morning. */
export const CAM = {
  id: 'd3',
  name: 'Door phone',
  role: VenueDeviceRole.Camera,
  online: false,
  last_seen_at: '2026-12-17T09:00:00Z',
};

export const LIST = { venueDevices: { management: [COUNTER, KITCHEN], local_ai: [CAM] } };
export const EMPTY = { venueDevices: { management: [], local_ai: [] } };
