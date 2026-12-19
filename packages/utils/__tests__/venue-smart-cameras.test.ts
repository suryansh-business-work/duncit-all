import { describe, expect, it } from 'vitest';
import {
  clampToFrame,
  editableTableZones,
  frameLineLength,
  framePolygonBounds,
  frameRectPolygon,
  isUsableFrameZone,
  isVenueNetworkCameraKind,
  lineSideMarker,
  otherVenueLineSide,
  renamedVenueCameraInput,
  tidyFramePoint,
  venueAddCameraKinds,
  VENUE_CAMERA_SPEEDS,
  VENUE_CAMERA_STATUS_COPY,
  VENUE_CAMERA_SWITCHES,
  VENUE_LINE_SIDES,
  venueCameraKindLabelKey,
  venueCameraPurposeLabelKey,
  venueCameraPurposes,
  venueCameraShownStatus,
} from '../src/venue-smart-cameras';
import { VENUE_SMART_FLAGS, type VenueSmartFlagKey } from '../src/venue-smart-flags';

const only =
  (...on: VenueSmartFlagKey[]) =>
  (flag: VenueSmartFlagKey) =>
    on.includes(flag);

describe('camera words and choices', () => {
  it('words OFFLINE and LOST apart', () => {
    expect(VENUE_CAMERA_STATUS_COPY.OFFLINE.labelKey).toBe('venueSmartCameras.cameras.status.offline');
    expect(VENUE_CAMERA_STATUS_COPY.LOST.hintKey).toBe('venueSmartCameras.cameras.status.lostHint');
    expect(venueCameraKindLabelKey('NVR_CHANNEL')).toBe('venueSmartCameras.cameras.kinds.nvr');
    expect(venueCameraPurposeLabelKey('ENTRY')).toBe('venueSmartCameras.cameras.purposes.door');
  });

  it('says a camera without its line or boxes is waiting for its set-up, not that its connection is lost', () => {
    const line = { in_side: 'LEFT' };
    const shown = (status: string, purpose: string, set: { counting_line?: unknown; table_zones?: unknown[]; last_heartbeat_at?: string | null } = {}) =>
      venueCameraShownStatus({ status, purpose, table_zones: [], last_heartbeat_at: '2026-12-19T08:00:00.000Z', ...set });
    expect(shown('OFFLINE', 'ENTRY')).toBe('SETUP');
    expect(shown('ONLINE', 'ENTRY', { counting_line: null })).toBe('SETUP');
    expect(shown('OFFLINE', 'TABLES', { counting_line: line })).toBe('SETUP');
    // Set up: the server's own word.
    expect(shown('OFFLINE', 'ENTRY', { counting_line: line })).toBe('OFFLINE');
    expect(shown('ONLINE', 'TABLES', { table_zones: [{ table_id: 't-1' }] })).toBe('ONLINE');
    // Set up a moment ago and never heard from: starting, not lost.
    expect(shown('OFFLINE', 'ENTRY', { counting_line: line, last_heartbeat_at: null })).toBe('STARTING');
    expect(shown('ONLINE', 'ENTRY', { counting_line: line, last_heartbeat_at: null })).toBe('ONLINE');
    // A pause and a lost picture are said even before the set-up.
    expect(shown('PAUSED', 'ENTRY')).toBe('PAUSED');
    expect(shown('LOST', 'TABLES')).toBe('LOST');
    expect(VENUE_CAMERA_STATUS_COPY.SETUP.labelKey).toBe('venueSmartCameras.cameras.status.setup');
    expect(VENUE_CAMERA_STATUS_COPY.STARTING.labelKey).toBe('venueSmartCameras.cameras.status.starting');
  });

  it('offers only the kinds whose flag is on, "this phone" with the phones', () => {
    expect(venueAddCameraKinds(only(VENUE_SMART_FLAGS.PHONE_CAMERAS))).toEqual(['THIS_PHONE', 'PHONE']);
    expect(venueAddCameraKinds(only(VENUE_SMART_FLAGS.NETWORK_CAMERAS))).toEqual(['IP', 'RTSP', 'NVR_CHANNEL']);
    expect(venueAddCameraKinds(only())).toEqual([]);
  });

  it('offers a door only with footfall and tables only with table monitoring', () => {
    expect(venueCameraPurposes(only(VENUE_SMART_FLAGS.FOOTFALL))).toEqual(['ENTRY']);
    expect(venueCameraPurposes(only(VENUE_SMART_FLAGS.TABLE_MONITORING, VENUE_SMART_FLAGS.FOOTFALL))).toEqual(['ENTRY', 'TABLES']);
    expect(venueCameraPurposes(only())).toEqual([]);
  });

  it('calls IP, RTSP and recorder cameras network cameras, and no phone', () => {
    expect(['IP', 'RTSP', 'NVR_CHANNEL'].every((kind) => isVenueNetworkCameraKind(kind))).toBe(true);
    expect(isVenueNetworkCameraKind('PHONE')).toBe(false);
    expect(isVenueNetworkCameraKind('THIS_PHONE')).toBe(false);
    expect(isVenueNetworkCameraKind(null)).toBe(false);
  });

  it('offers the three speeds the server takes and four switches', () => {
    expect(VENUE_CAMERA_SPEEDS.map((speed) => speed.fps)).toEqual([5, 10, 15]);
    expect(VENUE_CAMERA_SWITCHES.map((item) => item.key)).toEqual(['sync_counts_only', 'auto_reconnect', 'save_clips', 'microphone']);
  });
});

describe('renaming a saved camera', () => {
  const network = {
    __typename: 'VenueCameraNetwork',
    host: '192.168.1.20',
    port: 554,
    path: '/ch1',
    onvif_port: null,
    channel: 3,
    recorder_name: '',
    profile: '',
    codec: null,
    width: null,
    height: null,
    fps: null,
  };
  const camera = {
    id: 'c2',
    venue_id: 'v1',
    name: 'Old',
    area: '',
    kind: 'NVR_CHANNEL',
    purpose: 'TABLES',
    is_primary: false,
    capture_device_id: null,
    processor_device_id: 'd4',
    network,
    status: 'LOST',
  };

  it('sends everything back as it was but the name, and the address without a client __typename', () => {
    const { __typename, ...plain } = network;
    expect(__typename).toBe('VenueCameraNetwork');
    expect(renamedVenueCameraInput(camera, 'Hall')).toEqual({
      id: 'c2',
      venue_id: 'v1',
      name: 'Hall',
      area: '',
      kind: 'NVR_CHANNEL',
      purpose: 'TABLES',
      capture_device_id: null,
      processor_device_id: 'd4',
      network: plain,
      is_primary: false,
    });
  });

  it('keeps a phone camera’s missing network as it is', () => {
    expect(renamedVenueCameraInput({ ...camera, network: null }, 'Door').network).toBeNull();
  });
});

describe('drawing geometry', () => {
  it('keeps points inside the picture with four decimals', () => {
    expect(clampToFrame(2)).toBe(1);
    expect(tidyFramePoint({ x: 1.2, y: 0.123456 })).toEqual({ x: 1, y: 0.1235 });
    expect(tidyFramePoint({ x: -0.5, y: 0.5 })).toEqual({ x: 0, y: 0.5 });
  });

  it('marks the inside on the left or the right of the line walked from its first point', () => {
    const a = { x: 0.2, y: 0.5 };
    const b = { x: 0.8, y: 0.5 };
    // Walking right along the picture (y grows down), the left hand points up.
    expect(lineSideMarker(a, b, 'LEFT')).toEqual({ x: 0.5, y: expect.closeTo(0.38, 5) });
    expect(lineSideMarker(a, b, 'RIGHT')).toEqual({ x: 0.5, y: expect.closeTo(0.62, 5) });
    expect(lineSideMarker({ x: 0, y: 0 }, { x: 1, y: 0 }, 'LEFT').y).toBe(0);
    expect(frameLineLength(a, b)).toBeCloseTo(0.6);
  });

  it('swaps sides from the caller’s own pair, and keeps a side with no other', () => {
    expect(otherVenueLineSide('LEFT', VENUE_LINE_SIDES)).toBe('RIGHT');
    expect(otherVenueLineSide('RIGHT', VENUE_LINE_SIDES)).toBe('LEFT');
    expect(otherVenueLineSide('LEFT', ['LEFT'])).toBe('LEFT');
  });

  it('turns a drag either way into the same clockwise box', () => {
    const box = [
      { x: 0.1, y: 0.2 },
      { x: 0.4, y: 0.2 },
      { x: 0.4, y: 0.6 },
      { x: 0.1, y: 0.6 },
    ];
    expect(frameRectPolygon({ x: 0.4, y: 0.6 }, { x: 0.1, y: 0.2 })).toEqual(box);
    expect(framePolygonBounds(box)).toEqual({ x: 0.1, y: 0.2, width: expect.closeTo(0.3, 5), height: expect.closeTo(0.4, 5) });
  });

  it('calls a box too small when either side is under the minimum', () => {
    expect(isUsableFrameZone({ x: 0, y: 0 }, { x: 0.03, y: 0.03 })).toBe(true);
    expect(isUsableFrameZone({ x: 0, y: 0 }, { x: 0.02, y: 0.5 })).toBe(false);
    expect(isUsableFrameZone({ x: 0, y: 0 }, { x: 0.5, y: 0.02 })).toBe(false);
  });

  it('starts the zone editor from the saved zones, keeping waiting times and dropping extra fields', () => {
    const saved = [
      {
        table_id: 't1',
        table_label: 'Window 2',
        polygon: [
          { x: 0.1, y: 0.2, __typename: 'VenueFramePoint' },
          { x: 0.4, y: 0.6, __typename: 'VenueFramePoint' },
        ],
        occupied_after_sec: 90,
        vacant_after_sec: 300,
      },
    ];
    const zones = editableTableZones(saved);
    expect(zones).toEqual([
      {
        table_id: 't1',
        label: 'Window 2',
        polygon: [
          { x: 0.1, y: 0.2 },
          { x: 0.4, y: 0.6 },
        ],
        occupied_after_sec: 90,
        vacant_after_sec: 300,
      },
    ]);
    expect(zones[0]?.polygon[0]).not.toBe(saved[0]?.polygon[0]);
    expect(editableTableZones([])).toEqual([]);
  });
});
