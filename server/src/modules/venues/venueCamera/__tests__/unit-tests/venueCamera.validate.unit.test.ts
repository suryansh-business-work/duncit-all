/**
 * The camera input rules: an address must be on the venue's own network,
 * nothing may carry a username or password, and the counting line, table
 * zones and stream settings stay inside what the on-device AI can use.
 */
import { isCleanPath, isLanHost, lineSchema, networkSchema, settingsSchema, sourceSchema, zonesSchema } from '../../venueCamera.validate';

const firstMessage = (result: { success: boolean; error?: { issues: { message: string }[] } }) => result.error?.issues[0].message;

describe('isLanHost', () => {
  it.each(['10.0.0.5', '172.16.0.1', '172.31.255.254', '192.168.1.20', 'nvr', 'camera-1.local', 'door.lan', 'nvr.HOME', 'cam.internal', 'x.in-addr.arpa'])(
    'accepts %s',
    (host) => expect(isLanHost(host)).toBe(true)
  );

  it.each(['8.8.8.8', '172.32.0.1', '172.15.0.1', '11.0.0.1', '999.1.1.1', 'camera.example.com', 'evil.com', 'user:pass@192.168.1.2', '-bad.local', 'a..local', ''])(
    'refuses %s',
    (host) => expect(isLanHost(host)).toBe(false)
  );
});

describe('isCleanPath', () => {
  it.each(['/', '/stream1', '/cam/realmonitor?channel=1&subtype=0', '/h264/ch1/main/av_stream', '/live.sdp', '/h264Preview_01_sub', '/monkey=1'])('accepts %s', (path) =>
    expect(isCleanPath(path)).toBe(true)
  );

  it.each([
    'stream1',
    '/stream@1',
    '/x?u=rtsp://a',
    '/live?user=admin',
    '/live?channel=1&password=secret',
    '/live?pwd=1',
    '/live?token=abc',
    '/live?AUTH=1',
    '/live?login=me',
    '/live?key=1',
    '/user=admin_password=secret_channel=1_stream=0.sdp',
    '/user=admin&password=secret',
    '/live/pwd=secret?channel=1',
    '/live space',
  ])('refuses %s', (path) => expect(isCleanPath(path)).toBe(false));
});

describe('networkSchema', () => {
  it('fills the RTSP port and the root path, and keeps the rest optional', () => {
    expect(networkSchema.parse({ host: ' 192.168.1.20 ' })).toEqual({ host: '192.168.1.20', port: 554, path: '/', recorder_name: '', profile: '' });
  });

  it('says what is wrong with each field', () => {
    expect(firstMessage(networkSchema.safeParse({ host: '' }))).toBe('Enter the camera address');
    expect(firstMessage(networkSchema.safeParse({}))).toBe('Enter the camera address');
    expect(firstMessage(networkSchema.safeParse({ host: 'h'.repeat(254) }))).toBe('Enter the camera address');
    expect(firstMessage(networkSchema.safeParse({ host: '203.0.113.9' }))).toBe(
      'Use the camera’s address on the venue network (for example 192.168.1.20) without a username or password'
    );
    expect(firstMessage(networkSchema.safeParse({ host: 'nvr', port: 0 }))).toBe('The port is between 1 and 65535');
    expect(firstMessage(networkSchema.safeParse({ host: 'nvr', port: 65536 }))).toBe('The port is between 1 and 65535');
    expect(firstMessage(networkSchema.safeParse({ host: 'nvr', port: 1.5 }))).toBe('Enter the port as a whole number');
    expect(firstMessage(networkSchema.safeParse({ host: 'nvr', port: '554' }))).toBe('Enter the port');
    expect(firstMessage(networkSchema.safeParse({ host: 'nvr', path: '/a'.repeat(101) }))).toBe('Use at most 200 characters for the stream path');
    expect(firstMessage(networkSchema.safeParse({ host: 'nvr', path: '/live?password=1' }))).toBe('Enter the stream path without a username or password, starting with /');
    expect(firstMessage(networkSchema.safeParse({ host: 'nvr', onvif_port: 70000 }))).toBe('The ONVIF port is between 1 and 65535');
    expect(firstMessage(networkSchema.safeParse({ host: 'nvr', channel: 0 }))).toBe('The channel is between 1 and 256');
    expect(firstMessage(networkSchema.safeParse({ host: 'nvr', channel: 257 }))).toBe('The channel is between 1 and 256');
    expect(firstMessage(networkSchema.safeParse({ host: 'nvr', recorder_name: 'r'.repeat(61) }))).toBe('Use at most 60 characters for the recorder name');
    expect(firstMessage(networkSchema.safeParse({ host: 'nvr', profile: 'main<script>' }))).toBe('Use letters, numbers and spaces for the profile');
    expect(firstMessage(networkSchema.safeParse({ host: 'nvr', codec: 'VP9' }))).toBe('Choose H264, H265 or MJPEG');
    expect(firstMessage(networkSchema.safeParse({ host: 'nvr', width: 100 }))).toBe('Enter a width from 160 to 7680');
    expect(firstMessage(networkSchema.safeParse({ host: 'nvr', width: 8000 }))).toBe('Enter a width from 160 to 7680');
    expect(firstMessage(networkSchema.safeParse({ host: 'nvr', height: 100 }))).toBe('Enter a height from 120 to 4320');
    expect(firstMessage(networkSchema.safeParse({ host: 'nvr', height: 5000 }))).toBe('Enter a height from 120 to 4320');
    expect(firstMessage(networkSchema.safeParse({ host: 'nvr', fps: 0 }))).toBe('Enter a frame rate from 1 to 60');
    expect(firstMessage(networkSchema.safeParse({ host: 'nvr', fps: 61 }))).toBe('Enter a frame rate from 1 to 60');
  });
});

describe('sourceSchema', () => {
  const base = { venue_id: '507f1f77bcf86cd799439011', name: 'Door', kind: 'PHONE', purpose: 'ENTRY' };

  it('trims the name and fills the area and primary flag', () => {
    expect(sourceSchema.parse({ ...base, name: ' Door ' })).toMatchObject({ name: 'Door', area: '', is_primary: false });
  });

  it('says what is wrong with each field', () => {
    expect(firstMessage(sourceSchema.safeParse({ ...base, name: ' ' }))).toBe('Name the camera');
    expect(firstMessage(sourceSchema.safeParse({ ...base, name: 'n'.repeat(61) }))).toBe('Use at most 60 characters for the camera');
    expect(firstMessage(sourceSchema.safeParse({ ...base, area: 'a'.repeat(61) }))).toBe('Use at most 60 characters for the area');
    expect(firstMessage(sourceSchema.safeParse({ ...base, kind: 'WEBCAM' }))).toBe('Choose the kind of camera');
    expect(firstMessage(sourceSchema.safeParse({ ...base, purpose: 'KITCHEN' }))).toBe('Choose what the camera watches');
    expect(firstMessage(sourceSchema.safeParse({ ...base, capture_device_id: 'x' }))).toBe('Choose the camera phone');
    expect(firstMessage(sourceSchema.safeParse({ ...base, processor_device_id: 'x' }))).toBe('Choose the AI processor');
  });
});

describe('lineSchema', () => {
  it('accepts a line across the frame', () => {
    expect(lineSchema.parse({ x1: 0.1, y1: 0.5, x2: 0.9, y2: 0.5, in_side: 'LEFT' })).toEqual({ x1: 0.1, y1: 0.5, x2: 0.9, y2: 0.5, in_side: 'LEFT' });
  });

  it('refuses a point outside the frame, a missing side and a line too short to tell in from out', () => {
    expect(firstMessage(lineSchema.safeParse({ x1: -0.1, y1: 0, x2: 1, y2: 1, in_side: 'LEFT' }))).toBe('x1 is inside the frame (0 to 1)');
    expect(firstMessage(lineSchema.safeParse({ x1: 0, y1: 0, x2: 1, y2: 1.2, in_side: 'LEFT' }))).toBe('y2 is inside the frame (0 to 1)');
    expect(firstMessage(lineSchema.safeParse({ x1: 0, y1: 0, x2: 1, in_side: 'LEFT' }))).toBe('Enter y2');
    expect(firstMessage(lineSchema.safeParse({ x1: 0, y1: 0, x2: 1, y2: 1, in_side: 'UP' }))).toBe('Choose which side is in');
    const short = lineSchema.safeParse({ x1: 0.5, y1: 0.5, x2: 0.52, y2: 0.52, in_side: 'RIGHT' });
    expect(short.error?.issues[0]).toMatchObject({ message: 'Draw a longer counting line', path: ['x2'] });
  });
});

describe('zonesSchema', () => {
  const triangle = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
  ];
  const zone = (table_id: string, extra: object = {}) => ({ table_id, polygon: triangle, ...extra });

  it('fills the occupied and vacant waits', () => {
    expect(zonesSchema.parse([zone('507f1f77bcf86cd799439011')])).toEqual([
      { table_id: '507f1f77bcf86cd799439011', polygon: triangle, occupied_after_sec: 30, vacant_after_sec: 120 },
    ]);
  });

  it('refuses too few or too many corners, waits out of range, a table twice and too many zones', () => {
    const id = '507f1f77bcf86cd799439011';
    expect(firstMessage(zonesSchema.safeParse([{ table_id: id, polygon: triangle.slice(0, 2) }]))).toBe('A zone has at least 3 corners');
    expect(firstMessage(zonesSchema.safeParse([{ table_id: id, polygon: Array.from({ length: 13 }, () => ({ x: 0, y: 0 })) }]))).toBe(
      'A zone has at most 12 corners'
    );
    expect(firstMessage(zonesSchema.safeParse([zone(id, { occupied_after_sec: 4 })]))).toBe('Wait 5 to 600 seconds');
    expect(firstMessage(zonesSchema.safeParse([zone(id, { occupied_after_sec: 601 })]))).toBe('Wait 5 to 600 seconds');
    expect(firstMessage(zonesSchema.safeParse([zone(id, { vacant_after_sec: 9 })]))).toBe('Wait 10 to 1800 seconds');
    expect(firstMessage(zonesSchema.safeParse([zone(id, { vacant_after_sec: 1801 })]))).toBe('Wait 10 to 1800 seconds');
    expect(firstMessage(zonesSchema.safeParse([zone('nope')]))).toBe('Choose a table');
    expect(firstMessage(zonesSchema.safeParse([zone(id), zone(id)]))).toBe('Each table may have one zone per camera');
    const many = Array.from({ length: 51 }, (_v, index) => zone(`507f1f77bcf86cd7994390${String(index).padStart(2, '0')}`));
    expect(firstMessage(zonesSchema.safeParse(many))).toBe('At most 50 tables per camera');
  });
});

describe('settingsSchema', () => {
  it('fills the switches: counts only, reconnect on, no clips, no microphone', () => {
    expect(settingsSchema.parse({ fps: 10 })).toEqual({ fps: 10, save_clips: false, microphone: false, auto_reconnect: true, sync_counts_only: true });
  });

  it('takes only 5, 10 or 15 frames a second', () => {
    expect(firstMessage(settingsSchema.safeParse({ fps: 12 }))).toBe('Choose 5, 10 or 15 frames a second');
    expect(firstMessage(settingsSchema.safeParse({}))).toBe('Choose 5, 10 or 15 frames a second');
  });
});
