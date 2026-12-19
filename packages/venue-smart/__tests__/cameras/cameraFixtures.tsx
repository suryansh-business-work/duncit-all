import { fireEvent, screen } from '@testing-library/react';
import { VenueSmartCamera } from '../../src/cameras';
import { LIVE, makeHost, mountFloor, q, VENUE } from '../common/floor';

/** The camera page for cam-1, with a host a test can read. */
export const mountCamera = (options: Parameters<typeof mountFloor>[1] = {}) => {
  const host = makeHost();
  mountFloor(<VenueSmartCamera cameraId="cam-1" live={LIVE} {...host} />, options);
  return host;
};

/** Opens "More settings": the local AI, its name, its address and delete. */
export const openMore = async () => {
  fireEvent.click(await screen.findByTestId('camera-more'));
};

/** The venue's tables as the zones editor reads them. */
export const zoneTables = (tables = [{ id: 't-1', label: 'T1' }]) => q({ venueTables: { tables: tables.map((table) => ({ ...table })) } });

/** A door's counting line, across the middle. */
export const doorLine = { x1: 0.2, y1: 0.5, x2: 0.8, y2: 0.5, in_side: 'LEFT' };

/** A door camera as the server sends it: an IP camera, counted, with no line yet. */
export const camera = (over: Record<string, unknown> = {}) => ({
  id: 'cam-1',
  venue_id: VENUE,
  name: 'Front door',
  area: 'Main door',
  kind: 'IP',
  purpose: 'ENTRY',
  status: 'ONLINE',
  is_primary: true,
  last_heartbeat_at: '2026-12-17T08:00:00.000Z',
  capture_device_id: null,
  processor_device_id: 'd-9',
  counter_device_id: 'd-9',
  network: {
    host: '192.168.1.20',
    port: 554,
    path: '/stream1',
    onvif_port: null,
    channel: null,
    recorder_name: null,
    profile: 'main',
    codec: 'H264',
    width: 1280,
    height: 720,
    fps: 15,
  },
  counting_line: null,
  table_zones: [],
  settings: { fps: 10, save_clips: false, microphone: false, auto_reconnect: true, sync_counts_only: true },
  ...over,
});

export const cameraAnswer = (over: Record<string, unknown> = {}) => q({ venueCameraSource: camera(over) });

/** A board 200 by 100 pixels at the page's corner, so a pixel maps to a known fraction. */
export function sizeBoard(board: HTMLElement) {
  board.getBoundingClientRect = () => ({ left: 0, top: 0, right: 200, bottom: 100, width: 200, height: 100, x: 0, y: 0, toJSON: () => ({}) });
}
