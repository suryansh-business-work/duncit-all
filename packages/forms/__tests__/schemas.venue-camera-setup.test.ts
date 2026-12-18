/**
 * Venue Smart's camera set-up helpers. The QR reader's promise matters most: a
 * username or a password comes back apart, never inside the address.
 */
import { describe, expect, it } from 'vitest';
import {
  addVenueCameraDefaults,
  makeVenueZoneWaitsSchema,
  readCameraQr,
  toVenueCameraInputs,
  toVenueZoneWaits,
  venueZoneWaitsDefaults,
  type AddVenueCameraValues,
} from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => `${key}:${JSON.stringify(options?.vars ?? {})}`;

describe('reading a camera’s QR', () => {
  it('reads a full rtsp address, keeping the sign-in apart from the path', () => {
    const read = readCameraQr('rtsp://admin:P%40ss%3A1@192.168.1.20:8554/Streaming/Channels/302');
    expect(read).toEqual({
      host: '192.168.1.20',
      port: '8554',
      path: '/Streaming/Channels/302',
      channel: '3',
      signIn: { username: 'admin', password: 'P@ss:1' },
    });
  });

  it('takes a raw @ or a stray % in the password as it is', () => {
    expect(readCameraQr('RTSP://admin:p@ss%@10.0.0.5/live')).toMatchObject({ host: '10.0.0.5', path: '/live', signIn: { username: 'admin', password: 'p@ss%' } });
  });

  it('takes a sign-in out of the query, with its channel left in', () => {
    const read = readCameraQr('rtsp://192.168.1.20/cam/realmonitor?channel=2&subtype=1&user=admin&password=secret&token=abc');
    expect(read).toEqual({
      host: '192.168.1.20',
      port: '',
      path: '/cam/realmonitor?channel=2&subtype=1',
      channel: '2',
      signIn: { username: 'admin', password: 'secret' },
    });
    expect(readCameraQr('rtsp://nvr/?user=admin')).toEqual({ host: 'nvr', port: '', path: '', channel: '', signIn: { username: 'admin', password: '' } });
    expect(readCameraQr('rtsp://nvr/live?ch=900')).toMatchObject({ path: '/live?ch=900', channel: '' });
  });

  it('drops a path that has a sign-in written into it', () => {
    expect(readCameraQr('rtsp://192.168.1.20:554/user=admin_password=secret_channel=1.sdp')).toEqual({
      host: '192.168.1.20',
      port: '554',
      path: '',
      channel: '',
      signIn: null,
    });
  });

  it('reads a plain IP or a local name, with a port and a path when it has them', () => {
    expect(readCameraQr('192.168.1.20')).toEqual({ host: '192.168.1.20', port: '', path: '', channel: '', signIn: null });
    expect(readCameraQr('  front.local:8554/stream1 ')).toEqual({ host: 'front.local', port: '8554', path: '/stream1', channel: '', signIn: null });
    expect(readCameraQr('192.168.1.20:99999')).toMatchObject({ port: '' });
  });

  it('uses only the host of the camera’s web page', () => {
    expect(readCameraQr('http://192.168.1.20:80/login.html')).toEqual({ host: '192.168.1.20', port: '', path: '', channel: '', signIn: null });
  });

  it('finds the address among other lines', () => {
    expect(readCameraQr('Model\tDS-2CD\r\nSN123456\n192.168.1.64')).toMatchObject({ host: '192.168.1.64' });
  });

  it('says no to a maker’s app code, a public address and another kind of link', () => {
    for (const text of ['', 'ABCD-123456-EFGHI', 'E12345678', 'rtsp://203.0.113.5/live', 'https://example.com/app', 'wifi://192.168.1.2']) {
      expect(readCameraQr(text)).toBeNull();
    }
  });
});

describe('the cameras one add form saves', () => {
  const defaults = { phone: 'PHONE', entry: 'ENTRY' } as const;
  const values = (over: Partial<AddVenueCameraValues>): AddVenueCameraValues => ({
    ...addVenueCameraDefaults(),
    kind: 'NVR_CHANNEL',
    purpose: 'ENTRY',
    name: 'Hall',
    device_id: 'd4',
    host: '192.168.1.9',
    path: '/Streaming/Channels/102',
    ...over,
  });
  const inputs = (over: Partial<AddVenueCameraValues>) => toVenueCameraInputs(values(over), 'v1', defaults);

  it('is one camera for a single channel and for any other kind', () => {
    expect(inputs({ channel: ' 3 ', path: '/mine' })).toEqual({
      single: expect.objectContaining({ name: 'Hall', network: { host: '192.168.1.9', port: null, path: '/mine', channel: 3 } }),
      channels: [],
    });
    expect(inputs({ kind: 'PHONE', channel: '1-4' })).toEqual({ single: expect.objectContaining({ kind: 'PHONE', capture_device_id: 'd4' }), channels: [] });
  });

  it('is one camera per channel, each with its own name, door and stream', () => {
    const { single, channels: made } = inputs({ channel: '1-2' });
    expect(single).toBeNull();
    expect(made.map(({ channel, input }) => [channel, input.name, input.area, input.is_primary])).toEqual([
      [1, 'Hall 1', 'Hall 1', true],
      [2, 'Hall 2', 'Hall 2', true],
    ]);
    expect(made[1]?.input).toMatchObject({ network: { path: '/Streaming/Channels/202', channel: 2 } });
  });

  it('counts a shared door once, by its first channel', () => {
    expect(inputs({ channel: '4, 2', door: 'Main' }).channels.map(({ channel, input }) => [channel, input.area, input.is_primary])).toEqual([
      [2, 'Main', true],
      [4, 'Main', false],
    ]);
    expect(inputs({ channel: '1-2', purpose: 'TABLES' }).channels.map(({ input }) => input.is_primary)).toEqual([false, false]);
  });

  it('cuts a long name so it still fits with the channel, and leaves an unknown path as typed', () => {
    const [first] = inputs({ channel: '10-11', name: 'x'.repeat(60), path: '/mine' }).channels;
    expect(first?.input.name).toBe(`${'x'.repeat(57)} 10`);
    expect(first?.input).toMatchObject({ network: { path: '/mine' } });
  });
});

describe('a table zone’s waiting times', () => {
  const schema = makeVenueZoneWaitsSchema(t);

  it('opens on the zone’s own times, or the usual ones for a new box', () => {
    expect(venueZoneWaitsDefaults({ occupied_after_sec: 45, vacant_after_sec: 200 })).toEqual({ occupied_after_sec: '45', vacant_after_sec: '200' });
    expect(venueZoneWaitsDefaults({})).toEqual({ occupied_after_sec: '30', vacant_after_sec: '120' });
  });

  it('takes whole seconds within the server’s limits', () => {
    for (const [taken, free] of [['5', '10'], [' 600 ', '1800']] as const) {
      const read = schema.safeParse({ occupied_after_sec: taken, vacant_after_sec: free });
      expect(read.success && toVenueZoneWaits(read.data)).toEqual({ occupied_after_sec: Number(taken), vacant_after_sec: Number(free) });
    }
    const bad = schema.safeParse({ occupied_after_sec: '4', vacant_after_sec: '1801' });
    expect(bad.error?.issues.map(({ path, message }) => [path[0], message])).toEqual([
      ['occupied_after_sec', 'venueSmartCameras.cameras.zones.waitRange:{"min":5,"max":600}'],
      ['vacant_after_sec', 'venueSmartCameras.cameras.zones.waitRange:{"min":10,"max":1800}'],
    ]);
    expect(schema.safeParse({ occupied_after_sec: '', vacant_after_sec: '1.5' }).success).toBe(false);
  });
});
