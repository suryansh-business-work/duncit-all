import { fireEvent, screen } from '@testing-library/react';
import type { VenueSmartFlagKey } from '@duncit/utils';
import { VenueSmartCameras } from '../../src/cameras';
import { FLOOR_FLAGS, LIVE, makeHost, mountFloor, q, VENUE } from '../common/floor';
import { device } from '../devices/deviceFixtures';

/** One camera in the venue's list. */
export const row = (over: Record<string, unknown> = {}) => ({ id: 'cam-1', name: 'Front door', kind: 'IP', purpose: 'ENTRY', status: 'ONLINE', last_heartbeat_at: '2026-12-17T08:00:00.000Z', counting_line: { in_side: 'LEFT' }, table_zones: [], ...over });
export const list = (sources = [row()]) => q({ venueCameraSources: { sources } });
export const liveMode = (mode = 'AUTO') => q({ venueLiveSettings: { venue_id: VENUE, mode } });
export const processor = device({ id: 'd-9', name: 'AI box', role: 'PROCESSOR' });
export const phone = device({ id: 'd-5', name: 'Door phone', role: 'CAMERA' });

/** The cameras list for the venue, with a host a test can read. */
export const mountCameras = (options: Parameters<typeof mountFloor>[1] = {}) => {
  const host = makeHost();
  mountFloor(<VenueSmartCameras venueId={VENUE} live={LIVE} {...host} />, options);
  return host;
};

/** Every floor flag but these. */
export const without = (...off: VenueSmartFlagKey[]) => FLOOR_FLAGS.filter((flag) => !off.includes(flag));

export const openAdd = async () => {
  fireEvent.click(await screen.findByTestId('cameras-add'));
  return screen.getByTestId('add-camera');
};

export const next = () => fireEvent.click(screen.getByTestId('add-camera-next'));
