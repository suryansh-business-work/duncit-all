import { VenueSmartDevices } from '../../src/devices';
import { makeHost, mountFloor, q, VENUE } from '../common/floor';

/** The devices tool for the venue, with a host a test can read. */
export const mountDevices = (options: Parameters<typeof mountFloor>[1] = {}) => {
  const host = makeHost();
  mountFloor(<VenueSmartDevices venueId={VENUE} {...host} />, options);
  return host;
};

/** A paired counter tablet, online, as the server lists it. */
export const device = (over: Record<string, unknown> = {}) => ({
  id: 'd-1',
  name: 'Counter tablet',
  role: 'REGISTER',
  online: true,
  last_seen_at: '2026-12-17T08:00:00.000Z',
  ...over,
});

/** The venue's devices in the server's two groups. */
export const devicesAnswer = (management = [device()], localAi: Record<string, unknown>[] = []) =>
  q({ venueDevices: { management, local_ai: localAi } });
