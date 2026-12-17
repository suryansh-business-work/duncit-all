/**
 * A venue's paired devices against the in-memory database: the list the
 * owner (or a manager device) sees, renaming, changing a role, signing a
 * device out, the heartbeat that keeps a device online and renews its
 * session, and every way a device session stops being accepted.
 */
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { consoleEditors } from '@modules/portals/console-access';
import { EntityChangeLogModel } from '@modules/platform/entityAudit/entityAudit.model';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { makeContext } from '@test/harness';
import { DEVICE_SESSION_RENEW_WITHIN_SECONDS, DEVICE_SESSION_TTL_SECONDS } from '../../venueDevice.constants';
import { VenueDeviceModel } from '../../venueDevice.model';
import { venueDeviceResolvers } from '../../venueDevice.resolver';
import { sessionSecondsLeft } from '../../venueDevice.session';
import { guest, makeVenue, pairDevice, refusal, setVenueSmartFlags } from '../smartTestKit';

const { Query, Mutation } = venueDeviceResolvers;

const SECRET = `${process.env.JWT_SECRET || 'dev-secret'}:venue_device_session`;

const ENDED = { code: 'VENUE_DEVICE_SESSION_ENDED', message: 'This device has been signed out. Pair it again.' };

/** A token signed with the device-session key, with whatever claims a test needs. */
const forge = (claims: object, expiresIn: number = DEVICE_SESSION_TTL_SECONDS) => jwt.sign(claims, SECRET, { expiresIn });

async function claimsFor(deviceId: string) {
  const device = await VenueDeviceModel.findById(deviceId).lean();
  return { purpose: 'venue_device_session', did: deviceId, vid: device!.venue_id.toHexString(), role: device!.role, sv: device!.session_version };
}

beforeEach(async () => {
  await setVenueSmartFlags(true);
});

afterEach(() => jest.restoreAllMocks());

describe('the device list', () => {
  it('splits management devices from local AI ones and counts who is online', async () => {
    const venue = await makeVenue();
    const register = await pairDevice(venue, 'REGISTER', 'Counter');
    await pairDevice(venue, 'CAMERA', 'Door camera');
    const kitchen = await pairDevice(venue, 'KITCHEN', 'Kitchen');
    const gone = await pairDevice(venue, 'PROCESSOR', 'Old box');
    await VenueDeviceModel.updateOne({ _id: kitchen.deviceId }, { $set: { last_seen_at: new Date(Date.now() - 4 * 60_000) } });
    await VenueDeviceModel.updateOne({ _id: register.deviceId }, { $set: { last_seen_at: null } });
    await Mutation.revokeVenueDevice({}, { device_id: gone.deviceId }, venue.owner);
    const other = await makeVenue('Other cafe');
    await pairDevice(other, 'MANAGER', 'Their phone');

    const list = await Query.venueDevices({}, { venue_id: venue.venueId }, venue.owner);
    expect(list.management.map((device) => device.name)).toEqual(['Counter', 'Kitchen']);
    expect(list.local_ai.map((device) => device.name)).toEqual(['Door camera']);
    expect(list.local_ai[0]).toMatchObject({ group: 'LOCAL_AI', platform: 'ANDROID', model: 'Pixel 8', online: true, paired_by: 'Owner', permissions: ['CAMERA_REPORT'] });
    expect(list.management.map((device) => device.online)).toEqual([false, false]);
    expect(list.management[0].last_seen_at).toBeNull();
    expect(list).toMatchObject({ online: 1, total: 3, online_window_minutes: 3 });
  });

  it('is open to a manager device of the venue, with a blank session meaning the owner', async () => {
    const venue = await makeVenue();
    const manager = await pairDevice(venue, 'MANAGER', 'Manager phone');
    expect((await Query.venueDevices({}, { venue_id: venue.venueId, deviceSession: manager.session }, guest())).total).toBe(1);
    expect((await Query.venueDevices({}, { venue_id: venue.venueId, deviceSession: '   ' }, venue.owner)).total).toBe(1);
  });

  it('refuses a register, a device of another venue, a stranger and nobody', async () => {
    const venue = await makeVenue();
    const register = await pairDevice(venue, 'REGISTER');
    const other = await makeVenue('Other cafe');
    const theirManager = await pairDevice(other, 'MANAGER');
    expect(await refusal(() => Query.venueDevices({}, { venue_id: venue.venueId, deviceSession: register.session }, guest()))).toMatchObject({
      code: 'VENUE_DEVICE_FORBIDDEN',
      message: 'This device cannot do that',
    });
    expect(await refusal(() => Query.venueDevices({}, { venue_id: venue.venueId, deviceSession: theirManager.session }, guest()))).toMatchObject({
      code: 'VENUE_DEVICE_FORBIDDEN',
      message: 'This device is not paired with this venue',
    });
    expect((await refusal(() => Query.venueDevices({}, { venue_id: venue.venueId }, other.owner))).code).toBe('FORBIDDEN');
    expect((await refusal(() => Query.venueDevices({}, { venue_id: venue.venueId }, guest()))).code).toBe('UNAUTHENTICATED');
  });

  it('answers FEATURE_DISABLED while Venue Smart devices are off', async () => {
    const venue = await makeVenue();
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.DEVICES]);
    expect((await refusal(() => Query.venueDevices({}, { venue_id: venue.venueId }, venue.owner))).code).toBe('FEATURE_DISABLED');
  });
});

describe('renaming a device', () => {
  it('trims the new name and keeps everything else', async () => {
    const venue = await makeVenue();
    const device = await pairDevice(venue, 'KITCHEN', 'Kitchen');
    const renamed = await Mutation.renameVenueDevice({}, { device_id: device.deviceId, name: '  Grill tablet ' }, venue.owner);
    expect(renamed).toMatchObject({ id: device.deviceId, name: 'Grill tablet', role: 'KITCHEN' });
    expect((await VenueDeviceModel.findById(device.deviceId).lean())!.name).toBe('Grill tablet');
  });

  it('refuses a blank or long name, a bad id, and a device that is not paired', async () => {
    const venue = await makeVenue();
    const device = await pairDevice(venue, 'KITCHEN');
    expect(await refusal(() => Mutation.renameVenueDevice({}, { device_id: device.deviceId, name: ' ' }, venue.owner))).toMatchObject({
      code: 'BAD_USER_INPUT',
      fields: { input: 'Name the device' },
    });
    expect((await refusal(() => Mutation.renameVenueDevice({}, { device_id: device.deviceId, name: 'n'.repeat(61) }, venue.owner))).message).toBe(
      'Use at most 60 characters for the device name'
    );
    expect(await refusal(() => Mutation.renameVenueDevice({}, { device_id: 'nope', name: 'A' }, venue.owner))).toMatchObject({
      code: 'BAD_USER_INPUT',
      message: 'Choose a device',
    });
    expect(await refusal(() => Mutation.renameVenueDevice({}, { device_id: new Types.ObjectId().toHexString(), name: 'A' }, venue.owner))).toMatchObject({
      code: 'NOT_FOUND',
      message: 'Device not found',
    });
  });

  it('is refused to the owner of another venue', async () => {
    const venue = await makeVenue();
    const device = await pairDevice(venue, 'KITCHEN');
    const other = await makeVenue('Other cafe');
    expect((await refusal(() => Mutation.renameVenueDevice({}, { device_id: device.deviceId, name: 'Mine' }, other.owner))).code).toBe('FORBIDDEN');
  });
});

describe('changing a device’s role', () => {
  it('takes effect on the device’s next call and writes the change log', async () => {
    const venue = await makeVenue();
    const kitchen = await pairDevice(venue, 'KITCHEN', 'Kitchen');
    expect((await refusal(() => Query.venueDevices({}, { venue_id: venue.venueId, deviceSession: kitchen.session }, guest()))).code).toBe(
      'VENUE_DEVICE_FORBIDDEN'
    );
    const changed = await Mutation.setVenueDeviceRole({}, { device_id: kitchen.deviceId, role: 'MANAGER' }, venue.owner);
    expect(changed).toMatchObject({ role: 'MANAGER', group: 'MANAGEMENT' });
    expect((await Query.venueDevices({}, { venue_id: venue.venueId, deviceSession: kitchen.session }, guest())).total).toBe(1);
    const log = await EntityChangeLogModel.findOne({ entity_id: venue.venueId, field: 'venue_smart.device', old_value: 'Kitchen · KITCHEN' }).lean();
    expect(log).toMatchObject({ new_value: 'Kitchen · MANAGER (changed by Owner)' });
  });

  it('writes nothing when the role is the same, and refuses an unknown role', async () => {
    const venue = await makeVenue();
    const manager = await pairDevice(venue, 'MANAGER', 'Manager');
    const before = await EntityChangeLogModel.countDocuments({ entity_id: venue.venueId });
    expect((await Mutation.setVenueDeviceRole({}, { device_id: manager.deviceId, role: 'MANAGER', deviceSession: manager.session }, guest())).role).toBe(
      'MANAGER'
    );
    expect(await EntityChangeLogModel.countDocuments({ entity_id: venue.venueId })).toBe(before);
    expect(await refusal(() => Mutation.setVenueDeviceRole({}, { device_id: manager.deviceId, role: 'BOSS' }, venue.owner))).toMatchObject({
      code: 'BAD_USER_INPUT',
      message: 'Choose what this device will do',
    });
  });

  it('names the manager device that made the change', async () => {
    const venue = await makeVenue();
    const manager = await pairDevice(venue, 'MANAGER', 'Manager phone');
    const register = await pairDevice(venue, 'REGISTER', 'Counter');
    await Mutation.setVenueDeviceRole({}, { device_id: register.deviceId, role: 'KITCHEN', deviceSession: manager.session }, guest());
    const log = await EntityChangeLogModel.findOne({ entity_id: venue.venueId, old_value: 'Counter · REGISTER' }).lean();
    expect(log!.new_value).toBe('Counter · KITCHEN (changed by Manager phone)');
  });

  it('still writes the change log when the venue row has gone', async () => {
    const venue = await makeVenue();
    const manager = await pairDevice(venue, 'MANAGER', 'Manager phone');
    const kitchen = await pairDevice(venue, 'KITCHEN', 'Kitchen');
    await VenueModel.deleteOne({ _id: venue.venueId });
    await Mutation.setVenueDeviceRole({}, { device_id: kitchen.deviceId, role: 'REGISTER', deviceSession: manager.session }, guest());
    const log = await EntityChangeLogModel.findOne({ entity_id: venue.venueId, old_value: 'Kitchen · KITCHEN' }).lean();
    expect(log!.new_value).toBe('Kitchen · REGISTER (changed by Manager phone)');
  });
});

describe('signing a device out', () => {
  it('ends its session for good and writes the change log', async () => {
    const venue = await makeVenue();
    const camera = await pairDevice(venue, 'CAMERA', 'Door camera');
    const revoked = await Mutation.revokeVenueDevice({}, { device_id: camera.deviceId }, venue.owner);
    expect(revoked.revoked_at).not.toBeNull();
    expect(revoked.online).toBe(false);
    expect(await refusal(() => Mutation.heartbeatVenueDevice({}, { deviceSession: camera.session }))).toMatchObject(ENDED);
    expect((await refusal(() => Mutation.revokeVenueDevice({}, { device_id: camera.deviceId }, venue.owner))).code).toBe('NOT_FOUND');
    const log = await EntityChangeLogModel.findOne({ entity_id: venue.venueId, new_value: /signed out/ }).lean();
    expect(log).toMatchObject({ old_value: 'Door camera · CAMERA', new_value: 'Door camera · CAMERA (signed out by Owner)' });
  });

  it('answers NOT_FOUND when another sign-out got there first', async () => {
    const venue = await makeVenue();
    const camera = await pairDevice(venue, 'CAMERA');
    jest.spyOn(VenueDeviceModel, 'findOneAndUpdate').mockResolvedValueOnce(null);
    expect((await refusal(() => Mutation.revokeVenueDevice({}, { device_id: camera.deviceId }, venue.owner))).code).toBe('NOT_FOUND');
  });
});

describe('the heartbeat', () => {
  it('marks the device seen and answers the server clock, with no new session while the old one is young', async () => {
    const venue = await makeVenue();
    const register = await pairDevice(venue, 'REGISTER');
    await VenueDeviceModel.updateOne({ _id: register.deviceId }, { $set: { last_seen_at: new Date(Date.now() - 60 * 60_000) } });
    const beat = await Mutation.heartbeatVenueDevice({}, { deviceSession: ` ${register.session} ` });
    expect(beat).toMatchObject({ device_session: null, expires_at: null, device: { id: register.deviceId, online: true } });
    expect(Math.abs(Date.parse(beat.server_time) - Date.now())).toBeLessThan(5000);
    expect((await VenueDeviceModel.findById(register.deviceId).lean())!.last_seen_at!.getTime()).toBe(Date.parse(beat.server_time));
  });

  it('hands out a fresh session in the old one’s last month, and both keep working', async () => {
    const venue = await makeVenue();
    const camera = await pairDevice(venue, 'CAMERA');
    const ageing = forge(await claimsFor(camera.deviceId), 10 * 24 * 60 * 60);
    const beat = await Mutation.heartbeatVenueDevice({}, { deviceSession: ageing });
    expect(beat.device_session).toEqual(expect.any(String));
    expect(sessionSecondsLeft(beat.device_session!)).toBeGreaterThan(DEVICE_SESSION_RENEW_WITHIN_SECONDS);
    expect(Date.parse(beat.expires_at!) - Date.now()).toBeGreaterThan((DEVICE_SESSION_TTL_SECONDS - 60) * 1000);
    expect((await Mutation.heartbeatVenueDevice({}, { deviceSession: beat.device_session! })).device_session).toBeNull();
  });

  it('answers NOT_FOUND when the device was signed out between the check and the write', async () => {
    const venue = await makeVenue();
    const camera = await pairDevice(venue, 'CAMERA');
    jest.spyOn(VenueDeviceModel, 'findOneAndUpdate').mockResolvedValueOnce(null);
    expect((await refusal(() => Mutation.heartbeatVenueDevice({}, { deviceSession: camera.session }))).code).toBe('NOT_FOUND');
  });
});

describe('a device session that is no longer accepted', () => {
  it('refuses garbage, an empty session, another key and another purpose', async () => {
    const venue = await makeVenue();
    const camera = await pairDevice(venue, 'CAMERA');
    const claims = await claimsFor(camera.deviceId);
    expect(await refusal(() => Mutation.heartbeatVenueDevice({}, { deviceSession: 'not-a-token' }))).toMatchObject(ENDED);
    expect(await refusal(() => Mutation.heartbeatVenueDevice({}, { deviceSession: '  ' }))).toMatchObject(ENDED);
    expect(await refusal(() => Mutation.heartbeatVenueDevice({}, { deviceSession: jwt.sign(claims, 'some-other-key') }))).toMatchObject(ENDED);
    expect(await refusal(() => Mutation.heartbeatVenueDevice({}, { deviceSession: forge({ ...claims, purpose: 'member' }) }))).toMatchObject(ENDED);
    expect(await refusal(() => Mutation.heartbeatVenueDevice({}, { deviceSession: forge({ ...claims, did: 'nope' }) }))).toMatchObject(ENDED);
    expect(await refusal(() => Mutation.heartbeatVenueDevice({}, { deviceSession: forge({ ...claims, did: undefined }) }))).toMatchObject(ENDED);
    expect(await refusal(() => Mutation.heartbeatVenueDevice({}, { deviceSession: forge(claims, -10) }))).toMatchObject(ENDED);
  });

  it('refuses a session for a device that is gone, from an older session version, or for another venue', async () => {
    const venue = await makeVenue();
    const camera = await pairDevice(venue, 'CAMERA');
    const claims = await claimsFor(camera.deviceId);
    expect(await refusal(() => Mutation.heartbeatVenueDevice({}, { deviceSession: forge({ ...claims, did: new Types.ObjectId().toHexString() }) }))).toMatchObject(ENDED);
    expect(await refusal(() => Mutation.heartbeatVenueDevice({}, { deviceSession: forge({ ...claims, vid: new Types.ObjectId().toHexString() }) }))).toMatchObject(ENDED);
    await VenueDeviceModel.updateOne({ _id: camera.deviceId }, { $inc: { session_version: 1 } });
    expect(await refusal(() => Mutation.heartbeatVenueDevice({}, { deviceSession: camera.session }))).toMatchObject(ENDED);
  });

  it('reads 0 seconds left from a token it cannot read or one with no expiry', () => {
    expect(sessionSecondsLeft('garbage')).toBe(0);
    expect(sessionSecondsLeft(jwt.sign({ purpose: 'venue_device_session' }, SECRET))).toBe(0);
    expect(sessionSecondsLeft(forge({}, -100))).toBe(0);
  });
});

describe('Venues console staff', () => {
  it('may manage any venue’s devices and are named as Duncit staff', async () => {
    const venue = await makeVenue();
    const kitchen = await pairDevice(venue, 'KITCHEN', 'Kitchen');
    const staff = makeContext({ id: new Types.ObjectId().toHexString(), roles: consoleEditors('VENUE') });
    await Mutation.setVenueDeviceRole({}, { device_id: kitchen.deviceId, role: 'REGISTER' }, staff);
    const log = await EntityChangeLogModel.findOne({ entity_id: venue.venueId, old_value: 'Kitchen · KITCHEN' }).lean();
    expect(log!.new_value).toBe('Kitchen · REGISTER (changed by Duncit staff)');
  });
});
