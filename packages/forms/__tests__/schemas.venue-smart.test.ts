/**
 * Venue Smart's form rules — one set for the Venue Studio app and the Partners
 * portal, mirroring the server's limits. Every assertion is on a KEY.
 */
import { describe, expect, it } from 'vitest';

import {
  addVenueCameraDefaults,
  isCleanCameraPath,
  isLanCameraHost,
  isNumberBetween,
  makeAddVenueCameraSchema,
  makeVenueCameraAddressSchema,
  makeVenueCameraNameSchema,
  makeVenueDeviceNameSchema,
  makeVenueTableSchema,
  readdressedVenueCameraInput,
  toSaveVenueTableInput,
  toVenueCameraInput,
  toVenueTableAutomationInput,
  venueCameraAddressDefaults,
  venueCameraChannels,
  venueTableFormDefaults,
  type AddVenueCameraValues,
} from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key;

const issuesOf = (result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  result.success ? [] : (result.error?.issues ?? []).map((issue) => `${issue.path.join('.')}=${issue.message}`);

describe('a table', () => {
  const schema = makeVenueTableSchema(t);
  const valid = { label: 'T1', seats: '4', area: 'Window', floor: 'Ground' };
  const errorsOf = (values: typeof valid) => issuesOf(schema.safeParse(values));

  it('accepts a table within the server’s limits', () => {
    expect(errorsOf(valid)).toEqual([]);
    expect(errorsOf({ ...valid, seats: '1', area: '', floor: '' })).toEqual([]);
    expect(errorsOf({ ...valid, label: 'ABCDEFGHIJKL', seats: '50' })).toEqual([]);
  });

  it('saves one automation switch with the table as it is, its place in the order too', () => {
    const table = { id: 't1', venue_id: 'v1', label: 'T1', seats: 4, area: 'Window', floor: 'Ground', sort: 3, status: 'IN_USE' };
    expect(toVenueTableAutomationInput(table, 'notify_staff', false)).toEqual({
      id: 't1',
      venue_id: 'v1',
      label: 'T1',
      seats: 4,
      area: 'Window',
      floor: 'Ground',
      sort: 3,
      automations: { notify_staff: false },
    });
  });

  it('needs a name of at most 12 characters', () => {
    expect(errorsOf({ ...valid, label: '   ' })).toEqual(['label=venueSmartFloor.form.errors.nameRequired']);
    expect(errorsOf({ ...valid, label: 'ABCDEFGHIJKLM' })).toEqual(['label=venueSmartFloor.form.errors.tooLong:{"max":12}']);
  });

  it('takes only letters, numbers, spaces, - and _ in the name, starting with a letter or number', () => {
    const chars = 'label=venueSmartFloor.form.errors.nameChars';
    expect(errorsOf({ ...valid, label: '#1' })).toEqual([chars]);
    expect(errorsOf({ ...valid, label: '-T1' })).toEqual([chars]);
    expect(errorsOf({ ...valid, label: 'T/1' })).toEqual([chars]);
    expect(errorsOf({ ...valid, label: ' Patio 2 ' })).toEqual([]);
    expect(errorsOf({ ...valid, label: 'Bar_3-A' })).toEqual([]);
  });

  it('needs 1 to 50 whole seats', () => {
    const range = 'seats=venueSmartFloor.form.errors.seatsRange:{"min":1,"max":50}';
    expect(errorsOf({ ...valid, seats: '' })).toEqual(['seats=venueSmartFloor.form.errors.seatsRequired']);
    expect(errorsOf({ ...valid, seats: '0' })).toEqual([range]);
    expect(errorsOf({ ...valid, seats: '51' })).toEqual([range]);
    expect(errorsOf({ ...valid, seats: '2.5' })).toEqual([range]);
  });

  it('keeps area and floor to 40 characters', () => {
    const long = 'x'.repeat(41);
    expect(errorsOf({ ...valid, area: long, floor: long })).toEqual([
      'area=venueSmartFloor.form.errors.tooLong:{"max":40}',
      'floor=venueSmartFloor.form.errors.tooLong:{"max":40}',
    ]);
  });

  it('starts blank for a new table and from the table when editing', () => {
    expect(venueTableFormDefaults(null)).toEqual({ label: '', seats: '', area: '', floor: '' });
    expect(venueTableFormDefaults({ id: 't1', label: 'T1', seats: 6, area: 'Patio', floor: 'Roof' })).toEqual({
      label: 'T1',
      seats: '6',
      area: 'Patio',
      floor: 'Roof',
    });
  });

  it('sends trimmed text, seats as a number, and an id only when editing', () => {
    const values = { label: ' T1 ', seats: '4', area: ' Window ', floor: ' Ground ' };
    expect(toSaveVenueTableInput('v1', null, values)).toEqual({ venue_id: 'v1', label: 'T1', seats: 4, area: 'Window', floor: 'Ground' });
    expect(toSaveVenueTableInput('v1', 't1', values)).toMatchObject({ id: 't1', venue_id: 'v1' });
  });
});

describe('a device’s and a camera’s name', () => {
  it('needs 1 to 60 characters for a device', () => {
    const schema = makeVenueDeviceNameSchema(t);
    expect(issuesOf(schema.safeParse({ name: ' Counter tablet ' }))).toEqual([]);
    expect(issuesOf(schema.safeParse({ name: '  ' }))).toEqual(['name=venueSmartCameras.devices.form.nameRequired']);
    expect(issuesOf(schema.safeParse({ name: 'x'.repeat(61) }))).toEqual(['name=venueSmartCameras.devices.form.nameTooLong']);
  });

  it('needs 1 to 60 characters for a camera', () => {
    const schema = makeVenueCameraNameSchema(t);
    expect(issuesOf(schema.safeParse({ name: 'Hall' }))).toEqual([]);
    expect(issuesOf(schema.safeParse({ name: '' }))).toEqual(['name=venueSmartCameras.cameras.form.nameRequired']);
    expect(issuesOf(schema.safeParse({ name: 'x'.repeat(61) }))).toEqual(['name=venueSmartCameras.cameras.form.tooLong']);
  });
});

describe('network camera address rules (the server checks the same)', () => {
  it.each(['192.168.1.20', '10.0.0.5', '172.16.0.1', '172.31.255.254', 'nvr', 'camera.local', 'door.LAN', 'x.home', 'a.internal'])(
    'accepts %s on the venue network',
    (host) => expect(isLanCameraHost(host)).toBe(true),
  );

  it.each(['8.8.8.8', '172.15.0.1', '172.32.0.1', '192.168.1.300', 'camera.example.com', '', 'bad host', '10.0.0'])('refuses %s', (host) =>
    expect(isLanCameraHost(host)).toBe(false),
  );

  it('takes a path only when it starts with / and signs nothing in', () => {
    expect(isCleanCameraPath('/stream1')).toBe(true);
    expect(isCleanCameraPath('/live?channel=1&subtype=0')).toBe(true);
    expect(isCleanCameraPath('/live?flag')).toBe(true);
    expect(isCleanCameraPath('stream1')).toBe(false);
    expect(isCleanCameraPath('/admin@cam')).toBe(false);
    expect(isCleanCameraPath('/rtsp://x')).toBe(false);
    expect(isCleanCameraPath('/a b')).toBe(false);
    expect(isCleanCameraPath('/live?user=admin')).toBe(false);
    expect(isCleanCameraPath('/live?channel=1&Password=1234')).toBe(false);
  });

  it('refuses a sign-in written into the path itself, as some cameras do', () => {
    expect(isCleanCameraPath('/user=admin_password=1234_channel=1_stream=0.sdp')).toBe(false);
    expect(isCleanCameraPath('/user=admin&password=&channel=1&stream=0.sdp')).toBe(false);
    expect(isCleanCameraPath('/live;token=abc')).toBe(false);
    expect(isCleanCameraPath('/h264Preview_01_main')).toBe(true);
  });

  it('reads one channel, a range or a list, each once and in order', () => {
    expect(venueCameraChannels('3')).toEqual([3]);
    expect(venueCameraChannels('1-4')).toEqual([1, 2, 3, 4]);
    expect(venueCameraChannels('7, 3 - 1, 2')).toEqual([1, 2, 3, 7]);
    expect(venueCameraChannels('')).toEqual([]);
    expect(venueCameraChannels('1,')).toEqual([]);
    expect(venueCameraChannels('1-2-3')).toEqual([]);
    expect(venueCameraChannels('0-4')).toEqual([]);
    expect(venueCameraChannels('250-257')).toEqual([]);
  });

  it('reads whole numbers in a range only', () => {
    expect(isNumberBetween('554', 1, 65535)).toBe(true);
    expect(isNumberBetween('0', 1, 65535)).toBe(false);
    expect(isNumberBetween('65536', 1, 65535)).toBe(false);
    expect(isNumberBetween('5a', 1, 9)).toBe(false);
    expect(isNumberBetween('', 1, 9)).toBe(false);
  });
});

describe('the add-a-camera form', () => {
  const values = (over: Partial<AddVenueCameraValues>): AddVenueCameraValues => ({ ...addVenueCameraDefaults(), ...over });
  const issuesFor = (over: Partial<AddVenueCameraValues>) => {
    const result = makeAddVenueCameraSchema(t).safeParse(values(over));
    return result.success ? {} : Object.fromEntries(result.error.issues.map((issue) => [issue.path[0], issue.message]));
  };
  const defaults = { phone: 'PHONE', entry: 'ENTRY' } as const;

  it('starts with nothing picked and nothing typed', () => {
    expect(addVenueCameraDefaults()).toEqual({
      kind: null,
      purpose: null,
      name: '',
      door: '',
      device_id: '',
      host: '',
      port: '',
      path: '',
      channel: '',
    });
  });

  it('asks for a name and a device', () => {
    expect(issuesFor({ kind: 'PHONE' })).toEqual({
      name: 'venueSmartCameras.cameras.form.nameRequired',
      device_id: 'venueSmartCameras.cameras.form.deviceRequired',
    });
  });

  it('checks a network camera address, port, path and recorder channel', () => {
    const bad = { kind: 'NVR_CHANNEL', name: 'Hall', device_id: 'd4', host: '8.8.8.8', port: '70000', path: 'x', channel: '0' } as const;
    expect(issuesFor(bad)).toEqual({
      host: 'venueSmartCameras.cameras.form.hostInvalid',
      port: 'venueSmartCameras.cameras.form.portInvalid',
      path: 'venueSmartCameras.cameras.form.pathInvalid',
      channel: 'venueSmartCameras.cameras.form.channelInvalid:{"max":32}',
    });
    expect(issuesFor({ kind: 'IP', name: 'Hall', device_id: 'd4', host: '192.168.1.9' })).toEqual({});
  });

  it('takes several recorder channels only with a stream path that names the channel, 32 at a time', () => {
    const recorder = { kind: 'NVR_CHANNEL', name: 'Hall', device_id: 'd4', host: '192.168.1.9' } as const;
    expect(issuesFor({ ...recorder, channel: '3' })).toEqual({});
    expect(issuesFor({ ...recorder, channel: '1-4', path: '/Streaming/Channels/102' })).toEqual({});
    expect(issuesFor({ ...recorder, channel: '1-4', path: '/mine' })).toEqual({ channel: 'venueSmartCameras.cameras.form.channelsNeedBrand:{"max":32}' });
    expect(issuesFor({ ...recorder, channel: '1-33', path: '/Streaming/Channels/102' })).toEqual({
      channel: 'venueSmartCameras.cameras.form.channelsTooMany:{"max":32}',
    });
  });

  it('refuses a name or a door over 60 characters', () => {
    expect(issuesFor({ kind: 'PHONE', name: 'x'.repeat(61), door: 'y'.repeat(61), device_id: 'd3' })).toEqual({
      name: 'venueSmartCameras.cameras.form.tooLong',
      door: 'venueSmartCameras.cameras.form.tooLong',
    });
  });

  it('sends a door phone camera as its door’s main camera, filmed by the picked phone', () => {
    const door = { kind: 'PHONE', purpose: 'ENTRY', name: ' Door cam ', door: ' Main ', device_id: 'd3' } as const;
    expect(toVenueCameraInput(values(door), 'v1', defaults)).toEqual({
      venue_id: 'v1',
      name: 'Door cam',
      area: 'Main',
      is_primary: true,
      kind: 'PHONE',
      purpose: 'ENTRY',
      capture_device_id: 'd3',
    });
  });

  it('names the door after the camera when none is typed, and reads an unpicked kind and purpose as a door phone', () => {
    expect(toVenueCameraInput(values({ name: 'Gate', device_id: 'd3' }), 'v1', defaults)).toMatchObject({
      area: 'Gate',
      kind: 'PHONE',
      purpose: 'ENTRY',
    });
    expect(toVenueCameraInput(values({ kind: 'THIS_PHONE', name: 'Gate', device_id: 'd3' }), 'v1', defaults).kind).toBe('PHONE');
  });

  it('sends a network camera’s address with no username or password, and its channel only for a recorder', () => {
    const recorder = {
      kind: 'NVR_CHANNEL',
      purpose: 'TABLES',
      name: 'Hall',
      device_id: 'd4',
      host: ' 192.168.1.9 ',
      port: '8554',
      path: ' /ch ',
      channel: '3',
    } as const;
    expect(toVenueCameraInput(values(recorder), 'v1', defaults)).toEqual({
      venue_id: 'v1',
      name: 'Hall',
      area: '',
      is_primary: false,
      kind: 'NVR_CHANNEL',
      purpose: 'TABLES',
      processor_device_id: 'd4',
      network: { host: '192.168.1.9', port: 8554, path: '/ch', channel: 3 },
    });
    const rtsp = toVenueCameraInput(values({ kind: 'RTSP', name: 'Hall', device_id: 'd4', host: 'nvr', channel: '3' }), 'v1', defaults);
    expect(rtsp).toMatchObject({ network: { host: 'nvr', port: null, path: null, channel: null } });
    expect(JSON.stringify(rtsp)).not.toMatch(/user|pass/i);
  });
});

describe('changing a saved network camera’s address', () => {
  const recorder = {
    id: 'c1',
    venue_id: 'v1',
    name: 'Hall',
    area: '',
    kind: 'NVR_CHANNEL',
    purpose: 'TABLES',
    is_primary: false,
    capture_device_id: null,
    processor_device_id: 'd4',
    network: { host: '192.168.1.9', port: 8554, path: '/ch', channel: 3, codec: 'H264', width: 1280, height: 720, fps: 15 },
  } as const;
  const issuesFor = (over: Partial<AddVenueCameraValues>) => {
    const result = makeVenueCameraAddressSchema(t).safeParse({ ...venueCameraAddressDefaults(recorder), ...over });
    return result.success ? {} : Object.fromEntries(result.error.issues.map((issue) => [issue.path[0], issue.message]));
  };

  it('opens on the saved address as text, with no name or device to fill in', () => {
    expect(venueCameraAddressDefaults(recorder)).toEqual({
      ...addVenueCameraDefaults(),
      kind: 'NVR_CHANNEL',
      purpose: 'TABLES',
      host: '192.168.1.9',
      port: '8554',
      path: '/ch',
      channel: '3',
    });
    expect(venueCameraAddressDefaults({ kind: 'IP', purpose: 'ENTRY', network: null })).toMatchObject({ host: '', port: '', path: '', channel: '' });
    expect(issuesFor({})).toEqual({});
  });

  it('checks the new address with the add form’s own rules', () => {
    expect(issuesFor({ host: '8.8.8.8', port: '0', path: 'ch', channel: '' })).toEqual({
      host: 'venueSmartCameras.cameras.form.hostInvalid',
      port: 'venueSmartCameras.cameras.form.portInvalid',
      path: 'venueSmartCameras.cameras.form.pathInvalid',
      channel: 'venueSmartCameras.cameras.form.channelInvalid',
    });
  });

  it('takes one channel only: a saved camera is one camera', () => {
    expect(issuesFor({ channel: '1-4', path: '/Streaming/Channels/102' })).toEqual({ channel: 'venueSmartCameras.cameras.form.channelInvalid' });
  });

  it('sends the camera back as saved but for its new address, with no username or password', () => {
    const input = readdressedVenueCameraInput(recorder, { host: ' 192.168.1.40 ', port: '', path: ' ', channel: '5' });
    expect(input).toEqual({
      id: 'c1',
      venue_id: 'v1',
      name: 'Hall',
      area: '',
      kind: 'NVR_CHANNEL',
      purpose: 'TABLES',
      capture_device_id: null,
      processor_device_id: 'd4',
      is_primary: false,
      network: {
        host: '192.168.1.40',
        port: null,
        path: null,
        onvif_port: undefined,
        channel: 5,
        recorder_name: undefined,
        profile: undefined,
        codec: 'H264',
        width: 1280,
        height: 720,
        fps: 15,
      },
    });
    expect(JSON.stringify(input)).not.toMatch(/user|pass/i);
  });

  it('sends a plain IP camera with no channel', () => {
    const camera = { ...recorder, kind: 'IP', network: { host: '192.168.1.9' } } as const;
    expect(readdressedVenueCameraInput(camera, { host: 'cam.local', port: '554', path: '/live', channel: '7' }).network).toMatchObject({
      host: 'cam.local',
      port: 554,
      path: '/live',
      channel: null,
    });
  });
});
