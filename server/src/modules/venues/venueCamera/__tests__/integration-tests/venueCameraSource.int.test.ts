/**
 * Camera sources against the in-memory database: adding phone and network
 * cameras (never a password), the camera list and who sees which camera, the
 * main entry camera of an area, the counting line, table zones, stream
 * settings, pausing, the counter lease one device holds, and the camera flags.
 */
import { Types } from 'mongoose';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { guest, makeVenue, pairDevice, refusal, setVenueSmartFlags, type SmartVenue } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { VenueDeviceModel } from '@modules/venues/venueDevice/venueDevice.model';
import { VenueTableModel } from '@modules/venues/venueTable/venueTable.model';
import { venueTableResolvers } from '@modules/venues/venueTable/venueTable.resolver';
import { venueCameraResolvers } from '../../venueCamera.resolver';
import { VenueCameraSourceModel } from '../../venueCameraSource.model';

const { Query, Mutation } = venueCameraResolvers;

type Fields = Record<string, unknown>;

const saveCamera = (venue: SmartVenue, fields: Fields = {}, session?: string, ctx = venue.owner) =>
  Mutation.saveVenueCameraSource({}, { input: { venue_id: venue.venueId, name: 'Door', kind: 'IP', purpose: 'ENTRY', network: { host: '192.168.1.20' }, ...fields } as never, deviceSession: session }, ctx);

const phoneCamera = (venue: SmartVenue, deviceId: string, fields: Fields = {}) =>
  saveCamera(venue, { kind: 'PHONE', network: null, capture_device_id: deviceId, ...fields });

const addTable = (venue: SmartVenue, label: string) =>
  venueTableResolvers.Mutation.saveVenueTable({}, { input: { venue_id: venue.venueId, label, seats: 2 } }, venue.owner);

const triangle = [
  { x: 0.1, y: 0.1 },
  { x: 0.4, y: 0.1 },
  { x: 0.1, y: 0.4 },
];

beforeAll(async () => {
  await VenueCameraSourceModel.init();
  await VenueTableModel.init();
});

beforeEach(async () => {
  await setVenueSmartFlags(true);
});

afterEach(() => jest.restoreAllMocks());

describe('adding a camera', () => {
  it('saves a network camera with defaults, and nothing that signs in to it', async () => {
    const venue = await makeVenue();
    const camera = await saveCamera(venue, { area: ' Front ', network: { host: 'nvr.local', path: '/live', codec: 'H264', width: 1920, height: 1080, fps: 15 } });
    expect(camera).toMatchObject({
      venue_id: venue.venueId,
      name: 'Door',
      area: 'Front',
      kind: 'IP',
      purpose: 'ENTRY',
      capture_device_id: null,
      processor_device_id: null,
      network: { host: 'nvr.local', port: 554, path: '/live', onvif_port: null, channel: null, recorder_name: '', profile: '', codec: 'H264', width: 1920, height: 1080, fps: 15 },
      counting_line: null,
      is_primary: false,
      table_zones: [],
      settings: { fps: 10, save_clips: false, microphone: false, auto_reconnect: true, sync_counts_only: true },
      status: 'OFFLINE',
      last_heartbeat_at: null,
      counter_device_id: null,
      counter_until: null,
    });
    const stored = JSON.stringify(await VenueCameraSourceModel.findById(camera.id).lean());
    expect(stored).not.toMatch(/password|username|rtsp:\/\//i);
  });

  it('saves a phone camera filmed and processed by the same phone unless an AI processor is chosen', async () => {
    const venue = await makeVenue();
    const phone = await pairDevice(venue, 'CAMERA', 'Door phone');
    const box = await pairDevice(venue, 'PROCESSOR', 'AI box');
    const own = await phoneCamera(venue, phone.deviceId);
    expect(own).toMatchObject({ kind: 'PHONE', network: null, capture_device_id: phone.deviceId, processor_device_id: phone.deviceId });
    const split = await phoneCamera(venue, phone.deviceId, { name: 'Patio', processor_device_id: box.deviceId });
    expect(split.processor_device_id).toBe(box.deviceId);
    const recorder = await saveCamera(venue, { kind: 'NVR_CHANNEL', network: { host: '10.0.0.4', channel: 3 }, processor_device_id: box.deviceId });
    expect(recorder).toMatchObject({ capture_device_id: null, processor_device_id: box.deviceId, network: { channel: 3, codec: null } });
  });

  it('refuses what a kind of camera cannot have, field by field', async () => {
    const venue = await makeVenue();
    const phone = await pairDevice(venue, 'CAMERA');
    expect((await refusal(() => phoneCamera(venue, phone.deviceId, { network: { host: '192.168.1.2' } }))).fields).toEqual({
      network: 'A phone camera has no network address',
    });
    expect((await refusal(() => saveCamera(venue, { kind: 'PHONE', network: null }))).fields).toEqual({ capture_device_id: 'Choose the phone that films' });
    expect((await refusal(() => saveCamera(venue, { kind: 'RTSP', network: null }))).fields).toEqual({ 'network.host': 'Enter the camera address' });
    expect((await refusal(() => saveCamera(venue, { kind: 'NVR_CHANNEL' }))).fields).toEqual({ 'network.channel': 'Choose the recorder channel' });
    expect((await refusal(() => saveCamera(venue, { network: { host: 'cams.example.com' } }))).fields).toEqual({
      'network.host': 'Use the camera’s address on the venue network (for example 192.168.1.20) without a username or password',
    });
  });

  it('takes only a camera phone or AI processor still paired with this venue', async () => {
    const venue = await makeVenue();
    const register = await pairDevice(venue, 'REGISTER');
    const gone = await pairDevice(venue, 'CAMERA');
    await VenueDeviceModel.updateOne({ _id: gone.deviceId }, { $set: { revoked_at: new Date() } });
    const other = await makeVenue('Other cafe');
    const theirs = await pairDevice(other, 'CAMERA');
    const message = 'Choose a camera phone or AI processor paired with this venue';
    expect((await refusal(() => phoneCamera(venue, register.deviceId))).fields).toEqual({ capture_device_id: message });
    expect((await refusal(() => phoneCamera(venue, gone.deviceId))).fields).toEqual({ capture_device_id: message });
    expect((await refusal(() => saveCamera(venue, { processor_device_id: theirs.deviceId }))).fields).toEqual({ processor_device_id: message });
  });

  it('is for the owner or a manager device', async () => {
    const venue = await makeVenue();
    const manager = await pairDevice(venue, 'MANAGER');
    const phone = await pairDevice(venue, 'CAMERA');
    expect((await saveCamera(venue, {}, manager.session, guest())).name).toBe('Door');
    expect((await refusal(() => saveCamera(venue, {}, phone.session, guest()))).code).toBe('VENUE_DEVICE_FORBIDDEN');
    const other = await makeVenue('Other cafe');
    expect((await refusal(() => saveCamera(venue, {}, undefined, other.owner))).code).toBe('FORBIDDEN');
  });
});

describe('the main entry camera of an area', () => {
  it('moves to the newest camera made main in that area, leaving other areas and table cameras alone', async () => {
    const venue = await makeVenue();
    const front = await saveCamera(venue, { name: 'Front 1', area: 'Front', is_primary: true });
    const back = await saveCamera(venue, { name: 'Back', area: 'Back', is_primary: true });
    const tables = await saveCamera(venue, { name: 'Tables', area: 'front', purpose: 'TABLES', is_primary: true });
    const front2 = await saveCamera(venue, { name: 'Front 2', area: 'FRONT', is_primary: true });
    const rows = await VenueCameraSourceModel.find().sort({ created_at: 1 }).lean();
    expect(rows.map((row) => [row.name, row.is_primary, row.primary_entry])).toEqual([
      ['Front 1', false, false],
      ['Back', true, true],
      ['Tables', true, false],
      ['Front 2', true, true],
    ]);
    expect([front.id, back.id, tables.id]).toHaveLength(3);
    const resaved = await saveCamera(venue, { id: front2.id, name: 'Front 2b', area: 'Front', is_primary: true });
    expect(resaved).toMatchObject({ id: front2.id, name: 'Front 2b', is_primary: true });
  });

  it('answers CONFLICT when another camera became main at the same moment, and passes on other failures', async () => {
    const venue = await makeVenue();
    jest.spyOn(VenueCameraSourceModel, 'create').mockRejectedValueOnce(Object.assign(new Error('E11000'), { code: 11000 }));
    expect(await refusal(() => saveCamera(venue, { is_primary: true }))).toMatchObject({
      code: 'CONFLICT',
      message: 'Another camera just became the main entry camera of this area — try again',
    });
    jest.spyOn(VenueCameraSourceModel, 'create').mockRejectedValueOnce(new Error('disk full'));
    await expect(saveCamera(venue)).rejects.toThrow('disk full');
  });

  it('answers NOT_FOUND when changing a camera that is not this venue’s', async () => {
    const venue = await makeVenue();
    const other = await makeVenue('Other cafe');
    const theirs = await saveCamera(other);
    expect((await refusal(() => saveCamera(venue, { id: theirs.id }))).code).toBe('NOT_FOUND');
  });
});

describe('the camera list', () => {
  it('shows every camera to the owner, filtered by tab, with a count per tab and each zone’s table', async () => {
    const venue = await makeVenue();
    const phone = await pairDevice(venue, 'CAMERA');
    const table = await addTable(venue, 'T1');
    await phoneCamera(venue, phone.deviceId, { name: 'Phone cam', purpose: 'TABLES' });
    const ip = await saveCamera(venue, { name: 'IP cam', purpose: 'TABLES' });
    await Mutation.setVenueTableZones({}, { id: ip.id, zones: [{ table_id: table.id, polygon: triangle }] }, venue.owner);
    await saveCamera(venue, { name: 'RTSP cam', kind: 'RTSP' });
    const gone = await saveCamera(venue, { name: 'Gone' });
    await Mutation.deleteVenueCameraSource({}, { id: gone.id }, venue.owner);

    const all = await Query.venueCameraSources({}, { venue_id: venue.venueId }, venue.owner);
    expect(all.sources.map((source) => source.name)).toEqual(['Phone cam', 'IP cam', 'RTSP cam']);
    expect(all.counts).toEqual({ all: 3, phones: 1, ip: 2 });
    expect(all.sources[1].table_zones).toEqual([{ table_id: table.id, table_label: 'T1', polygon: triangle, occupied_after_sec: 30, vacant_after_sec: 120 }]);
    expect((await Query.venueCameraSources({}, { venue_id: venue.venueId, kind: 'PHONE' }, venue.owner)).sources.map((source) => source.name)).toEqual([
      'Phone cam',
    ]);
    expect((await Query.venueCameraSources({}, { venue_id: venue.venueId, kind: 'IP' }, venue.owner)).sources).toHaveLength(2);
    expect((await refusal(() => Query.venueCameraSources({}, { venue_id: venue.venueId, kind: 'USB' }, venue.owner))).message).toBe('Choose All, Phones or IP');
  });

  it('shows a camera phone only the cameras it films or processes', async () => {
    const venue = await makeVenue();
    const phone = await pairDevice(venue, 'CAMERA');
    const box = await pairDevice(venue, 'PROCESSOR');
    const mine = await phoneCamera(venue, phone.deviceId);
    const boxed = await saveCamera(venue, { processor_device_id: box.deviceId });
    const list = await Query.venueCameraSources({}, { venue_id: venue.venueId, deviceSession: phone.session }, guest());
    expect(list.sources.map((source) => source.id)).toEqual([mine.id]);
    expect(list.counts).toEqual({ all: 1, phones: 1, ip: 0 });
    expect((await Query.venueCameraSource({}, { id: boxed.id, deviceSession: box.session }, guest())).id).toBe(boxed.id);
    expect(await refusal(() => Query.venueCameraSource({}, { id: boxed.id, deviceSession: phone.session }, guest()))).toMatchObject({
      code: 'VENUE_DEVICE_FORBIDDEN',
      message: 'This device does not run this camera',
    });
    const register = await pairDevice(venue, 'REGISTER');
    expect((await refusal(() => Query.venueCameraSources({}, { venue_id: venue.venueId, deviceSession: register.session }, guest()))).code).toBe(
      'VENUE_DEVICE_FORBIDDEN'
    );
  });

  it('shows a blank table name for a zone whose table has gone', async () => {
    const venue = await makeVenue();
    const table = await addTable(venue, 'T9');
    const cam = await saveCamera(venue, { purpose: 'TABLES' });
    await Mutation.setVenueTableZones({}, { id: cam.id, zones: [{ table_id: table.id, polygon: triangle }] }, venue.owner);
    await VenueTableModel.deleteOne({ _id: table.id });
    expect((await Query.venueCameraSource({}, { id: cam.id }, venue.owner)).table_zones[0].table_label).toBe('');
  });

  it('answers NOT_FOUND for a deleted camera and refuses a bad id', async () => {
    const venue = await makeVenue();
    const cam = await saveCamera(venue);
    expect(await Mutation.deleteVenueCameraSource({}, { id: cam.id }, venue.owner)).toBe(true);
    expect((await refusal(() => Query.venueCameraSource({}, { id: cam.id }, venue.owner))).code).toBe('NOT_FOUND');
    expect((await refusal(() => Query.venueCameraSource({}, { id: 'x' }, venue.owner))).message).toBe('Choose a camera');
  });
});

describe('what a camera watches and how it runs', () => {
  it('sets and removes an entry camera’s counting line, and refuses one on a table camera', async () => {
    const venue = await makeVenue();
    const entry = await saveCamera(venue);
    const line = { x1: 0.1, y1: 0.5, x2: 0.9, y2: 0.5, in_side: 'RIGHT' };
    expect((await Mutation.setVenueCameraLine({}, { id: entry.id, line }, venue.owner)).counting_line).toEqual(line);
    expect((await Mutation.setVenueCameraLine({}, { id: entry.id, line: null }, venue.owner)).counting_line).toBeNull();
    expect((await Mutation.setVenueCameraLine({}, { id: entry.id }, venue.owner)).counting_line).toBeNull();
    const tables = await saveCamera(venue, { purpose: 'TABLES' });
    expect((await refusal(() => Mutation.setVenueCameraLine({}, { id: tables.id, line }, venue.owner))).fields).toEqual({
      counting_line: 'Only an entry camera counts people at a line',
    });
  });

  it('sets a table camera’s zones on this venue’s live tables only', async () => {
    const venue = await makeVenue();
    const t1 = await addTable(venue, 'T1');
    const cam = await saveCamera(venue, { purpose: 'TABLES' });
    const zoned = await Mutation.setVenueTableZones({}, { id: cam.id, zones: [{ table_id: t1.id, polygon: triangle, vacant_after_sec: 300 }] }, venue.owner);
    expect(zoned.table_zones).toEqual([{ table_id: t1.id, table_label: 'T1', polygon: triangle, occupied_after_sec: 30, vacant_after_sec: 300 }]);
    const other = await makeVenue('Other cafe');
    const theirs = await addTable(other, 'X1');
    expect((await refusal(() => Mutation.setVenueTableZones({}, { id: cam.id, zones: [{ table_id: theirs.id, polygon: triangle }] }, venue.owner))).fields).toEqual({
      table_zones: 'Choose tables of this venue',
    });
    const entry = await saveCamera(venue);
    expect((await refusal(() => Mutation.setVenueTableZones({}, { id: entry.id, zones: [{ table_id: t1.id, polygon: triangle }] }, venue.owner))).fields).toEqual({
      table_zones: 'Only a table camera watches tables',
    });
    expect((await Mutation.setVenueTableZones({}, { id: entry.id, zones: [] }, venue.owner)).table_zones).toEqual([]);
  });

  it('answers FEATURE_DISABLED for zones while table monitoring is off', async () => {
    const venue = await makeVenue();
    const cam = await saveCamera(venue, { purpose: 'TABLES' });
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.TABLE_MONITORING]);
    expect((await refusal(() => Mutation.setVenueTableZones({}, { id: cam.id, zones: [] }, venue.owner))).code).toBe('FEATURE_DISABLED');
  });

  it('saves the stream settings', async () => {
    const venue = await makeVenue();
    const cam = await saveCamera(venue);
    const saved = await Mutation.setVenueCameraSettings({}, { id: cam.id, settings: { fps: 5, save_clips: true } }, venue.owner);
    expect(saved.settings).toEqual({ fps: 5, save_clips: true, microphone: false, auto_reconnect: true, sync_counts_only: true });
    expect((await refusal(() => Mutation.setVenueCameraSettings({}, { id: cam.id, settings: { fps: 30 } }, venue.owner))).code).toBe('BAD_USER_INPUT');
  });
});

describe('pausing and reporting a camera’s status', () => {
  it('lets the venue pause; the camera phone reports online or lost but never un-pauses', async () => {
    const venue = await makeVenue();
    const phone = await pairDevice(venue, 'CAMERA');
    const manager = await pairDevice(venue, 'MANAGER');
    const cam = await phoneCamera(venue, phone.deviceId);
    await Mutation.claimVenueCameraCounter({}, { id: cam.id, deviceSession: phone.session }, guest());
    const online = await Mutation.setVenueCameraStatus({}, { id: cam.id, status: 'ONLINE', deviceSession: phone.session }, guest());
    expect(online.status).toBe('ONLINE');
    expect(online.last_heartbeat_at).not.toBeNull();
    expect((await refusal(() => Mutation.setVenueCameraStatus({}, { id: cam.id, status: 'PAUSED', deviceSession: phone.session }, guest()))).code).toBe(
      'VENUE_DEVICE_FORBIDDEN'
    );
    const paused = await Mutation.setVenueCameraStatus({}, { id: cam.id, status: 'PAUSED', deviceSession: manager.session }, guest());
    expect(paused).toMatchObject({ status: 'PAUSED', last_heartbeat_at: online.last_heartbeat_at });
    expect((await Mutation.setVenueCameraStatus({}, { id: cam.id, status: 'LOST', deviceSession: phone.session }, guest())).status).toBe('PAUSED');
    expect((await Mutation.setVenueCameraStatus({}, { id: cam.id, status: 'OFFLINE' }, venue.owner)).status).toBe('OFFLINE');
    expect((await refusal(() => Mutation.setVenueCameraStatus({}, { id: cam.id, status: 'BROKEN' }, venue.owner))).message).toBe('Choose a camera status');
  });

  it('reads an online camera as offline once its phone has gone silent, and a pause or lost video as it is', async () => {
    const venue = await makeVenue();
    const phone = await pairDevice(venue, 'CAMERA');
    const cam = await phoneCamera(venue, phone.deviceId);
    const read = async () => (await Query.venueCameraSource({}, { id: cam.id }, venue.owner)).status;
    const runOut = () => VenueCameraSourceModel.updateOne({ _id: cam.id }, { $set: { 'counter_lease.until': new Date(Date.now() - 1000) } });
    await Mutation.claimVenueCameraCounter({}, { id: cam.id, deviceSession: phone.session }, guest());
    await Mutation.setVenueCameraStatus({}, { id: cam.id, status: 'ONLINE', deviceSession: phone.session }, guest());
    expect(await read()).toBe('ONLINE');
    // The phone's battery ran out: it renews nothing and says nothing.
    await runOut();
    expect(await read()).toBe('OFFLINE');
    // Back again: its next claim is enough.
    await Mutation.claimVenueCameraCounter({}, { id: cam.id, deviceSession: phone.session }, guest());
    expect(await read()).toBe('ONLINE');
    await Mutation.setVenueCameraStatus({}, { id: cam.id, status: 'LOST', deviceSession: phone.session }, guest());
    await runOut();
    expect(await read()).toBe('LOST');
    await Mutation.setVenueCameraStatus({}, { id: cam.id, status: 'PAUSED' }, venue.owner);
    expect(await read()).toBe('PAUSED');
  });
});

describe('the counter lease', () => {
  it('lets one device count a camera at a time, renews for the holder, and frees up once it runs out', async () => {
    const venue = await makeVenue();
    const phone = await pairDevice(venue, 'CAMERA');
    const box = await pairDevice(venue, 'PROCESSOR');
    const cam = await phoneCamera(venue, phone.deviceId, { processor_device_id: box.deviceId });
    const claimed = await Mutation.claimVenueCameraCounter({}, { id: cam.id, deviceSession: phone.session }, guest());
    expect(claimed.counter_device_id).toBe(phone.deviceId);
    expect(Date.parse(claimed.counter_until!) - Date.now()).toBeGreaterThan(100_000);
    expect((await Mutation.claimVenueCameraCounter({}, { id: cam.id, deviceSession: phone.session }, guest())).counter_device_id).toBe(phone.deviceId);
    expect(await refusal(() => Mutation.claimVenueCameraCounter({}, { id: cam.id, deviceSession: box.session }, guest()))).toMatchObject({
      code: 'VENUE_CAMERA_LEASE_HELD',
      message: 'Another device is counting this camera right now',
    });
    await VenueCameraSourceModel.updateOne({ _id: cam.id }, { $set: { 'counter_lease.until': new Date(Date.now() - 1000) } });
    expect((await Query.venueCameraSource({}, { id: cam.id }, venue.owner)).counter_device_id).toBeNull();
    expect((await Mutation.claimVenueCameraCounter({}, { id: cam.id, deviceSession: box.session }, guest())).counter_device_id).toBe(box.deviceId);
  });

  it('is only for camera devices', async () => {
    const venue = await makeVenue();
    const phone = await pairDevice(venue, 'CAMERA');
    const manager = await pairDevice(venue, 'MANAGER');
    const cam = await phoneCamera(venue, phone.deviceId);
    expect(await refusal(() => Mutation.claimVenueCameraCounter({}, { id: cam.id }, venue.owner))).toMatchObject({
      code: 'VENUE_DEVICE_FORBIDDEN',
      message: 'Only a camera phone or AI processor counts a camera',
    });
    expect((await refusal(() => Mutation.claimVenueCameraCounter({}, { id: cam.id, deviceSession: manager.session }, guest()))).code).toBe('VENUE_DEVICE_FORBIDDEN');
  });

  it('is given back by its holder only, or taken away by the owner or a manager', async () => {
    const venue = await makeVenue();
    const phone = await pairDevice(venue, 'CAMERA');
    const box = await pairDevice(venue, 'PROCESSOR');
    const manager = await pairDevice(venue, 'MANAGER');
    const cam = await phoneCamera(venue, phone.deviceId, { processor_device_id: box.deviceId });
    const claim = () => Mutation.claimVenueCameraCounter({}, { id: cam.id, deviceSession: phone.session }, guest());
    await claim();
    expect(await Mutation.releaseVenueCameraCounter({}, { id: cam.id, deviceSession: box.session }, guest())).toBe(false);
    expect(await Mutation.releaseVenueCameraCounter({}, { id: cam.id, deviceSession: phone.session }, guest())).toBe(true);
    await claim();
    expect(await Mutation.releaseVenueCameraCounter({}, { id: cam.id, deviceSession: manager.session }, guest())).toBe(true);
    await claim();
    expect(await Mutation.releaseVenueCameraCounter({}, { id: cam.id }, venue.owner)).toBe(true);
    expect(await Mutation.releaseVenueCameraCounter({}, { id: cam.id }, venue.owner)).toBe(false);
  });

  it('follows the camera’s purpose: footfall for a doorway, table monitoring for tables', async () => {
    const venue = await makeVenue();
    const phone = await pairDevice(venue, 'CAMERA');
    const door = await phoneCamera(venue, phone.deviceId);
    const tables = await phoneCamera(venue, phone.deviceId, { purpose: 'TABLES' });
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.FOOTFALL]);
    expect((await refusal(() => Mutation.claimVenueCameraCounter({}, { id: door.id, deviceSession: phone.session }, guest()))).code).toBe('FEATURE_DISABLED');
    expect((await refusal(() => Mutation.releaseVenueCameraCounter({}, { id: door.id }, venue.owner))).code).toBe('FEATURE_DISABLED');
    expect((await Mutation.claimVenueCameraCounter({}, { id: tables.id, deviceSession: phone.session }, guest())).counter_device_id).toBe(phone.deviceId);
    await setVenueSmartFlags(true, [VENUE_SMART_FLAG.FOOTFALL]);
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.TABLE_MONITORING]);
    expect((await refusal(() => Mutation.claimVenueCameraCounter({}, { id: tables.id, deviceSession: phone.session }, guest()))).code).toBe('FEATURE_DISABLED');
  });
});

describe('the camera flags', () => {
  it('splits phone cameras from network cameras, and keeps the list open while either is on', async () => {
    const venue = await makeVenue();
    const phone = await pairDevice(venue, 'CAMERA');
    const phoneCam = await phoneCamera(venue, phone.deviceId);
    const ipCam = await saveCamera(venue);

    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.PHONE_CAMERAS]);
    expect((await refusal(() => phoneCamera(venue, phone.deviceId))).code).toBe('FEATURE_DISABLED');
    expect((await refusal(() => Query.venueCameraSource({}, { id: phoneCam.id }, venue.owner))).code).toBe('FEATURE_DISABLED');
    expect((await Query.venueCameraSource({}, { id: ipCam.id }, venue.owner)).id).toBe(ipCam.id);
    expect((await Query.venueCameraSources({}, { venue_id: venue.venueId }, venue.owner)).counts.all).toBe(2);

    await setVenueSmartFlags(true, [VENUE_SMART_FLAG.PHONE_CAMERAS]);
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.NETWORK_CAMERAS]);
    expect((await refusal(() => saveCamera(venue, { kind: 'RTSP' }))).code).toBe('FEATURE_DISABLED');
    expect((await refusal(() => Mutation.deleteVenueCameraSource({}, { id: ipCam.id }, venue.owner))).code).toBe('FEATURE_DISABLED');
    expect((await Query.venueCameraSources({}, { venue_id: venue.venueId }, venue.owner)).counts.all).toBe(2);

    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.PHONE_CAMERAS]);
    expect(await refusal(() => Query.venueCameraSources({}, { venue_id: venue.venueId }, venue.owner))).toMatchObject({ code: 'FEATURE_DISABLED' });
    expect((await refusal(() => Query.venueCameraSources({}, { venue_id: new Types.ObjectId().toHexString() }, venue.owner))).code).toBe('FEATURE_DISABLED');
  });
});
