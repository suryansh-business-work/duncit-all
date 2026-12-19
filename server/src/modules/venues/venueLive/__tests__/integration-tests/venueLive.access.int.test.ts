/**
 * Who may watch a venue's camera live, and which phone may send its pictures,
 * against the in-memory database.
 */
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { consoleEditors } from '@modules/portals/console-access';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { VenueCameraSourceModel } from '@modules/venues/venueCamera/venueCameraSource.model';
import { makeVenue, pairDevice, putOnPlan, refusal, setVenueSmartFlags } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { VenueDeviceModel } from '@modules/venues/venueDevice/venueDevice.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { makeContext } from '@test/harness';
import { mayPublish, mayWatch, stopReasonOf } from '../../venueLive.access';
import { VenueLiveSettingsModel } from '../../venueLiveSettings.model';
import { cameraPhone, onDevice, person, removeCamera } from '../liveTestKit';

const staffContext = (id = new Types.ObjectId().toHexString()) => makeContext({ id, roles: consoleEditors('VENUE') });

beforeEach(async () => {
  await setVenueSmartFlags(true);
});

describe('who may watch', () => {
  it('the venue’s owner and a manager device, in the mode the venue chose', async () => {
    const venue = await makeVenue();
    const { cameraId } = await cameraPhone(venue);
    const manager = await pairDevice(venue, 'MANAGER');
    expect(await mayWatch(person(venue.owner), cameraId)).toEqual({ venueId: venue.venueId, mode: 'AUTO' });
    await VenueLiveSettingsModel.create({ venue_id: venue.venueId, mode: 'LOCAL_ONLY' });
    expect(await mayWatch(onDevice(manager.session), cameraId)).toEqual({ venueId: venue.venueId, mode: 'LOCAL_ONLY' });
  });

  it('not another venue’s owner or manager, nor a till, a kitchen screen or the camera phone itself', async () => {
    const venue = await makeVenue();
    const { cameraId, session } = await cameraPhone(venue);
    const other = await makeVenue('Other cafe');
    const theirs = await pairDevice(other, 'MANAGER');
    const till = await pairDevice(venue, 'REGISTER');
    const kitchen = await pairDevice(venue, 'KITCHEN');
    expect((await refusal(() => mayWatch(person(other.owner), cameraId))).code).toBe('FORBIDDEN');
    for (const device of [theirs.session, till.session, kitchen.session, session]) {
      expect((await refusal(() => mayWatch(onDevice(device), cameraId))).code).toBe('VENUE_DEVICE_FORBIDDEN');
    }
    expect((await refusal(() => mayWatch({ user: null, deviceSession: null }, cameraId))).code).toBe('UNAUTHENTICATED');
  });

  it('never Duncit staff, except on a venue of their own', async () => {
    const venue = await makeVenue();
    const { cameraId } = await cameraPhone(venue);
    expect(await refusal(() => mayWatch(person(staffContext()), cameraId))).toMatchObject({
      code: 'VENUE_DEVICE_FORBIDDEN',
      message: 'Only the venue can watch its cameras',
    });
    const editorWhoOwnsIt = staffContext(venue.ownerId);
    expect(await mayWatch(person(editorWhoOwnsIt), cameraId)).toMatchObject({ venueId: venue.venueId });
  });

  it('only while the plan, the camera switch and the camera last', async () => {
    const venue = await makeVenue();
    const { cameraId } = await cameraPhone(venue);
    const owner = person(venue.owner);
    await putOnPlan(venue.venueId, 'AI_SMART_PLUS', -1);
    expect((await refusal(() => mayWatch(owner, cameraId))).code).toBe('VENUE_PLAN_REQUIRED');
    await putOnPlan(venue.venueId);
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.PHONE_CAMERAS]);
    expect((await refusal(() => mayWatch(owner, cameraId))).code).toBe('FEATURE_DISABLED');
    await setVenueSmartFlags(true);
    await removeCamera(venue, cameraId);
    expect((await refusal(() => mayWatch(owner, cameraId))).code).toBe('NOT_FOUND');
  });
});

describe('who may send a camera’s pictures', () => {
  it('the phone that films it, and the AI processor that runs it', async () => {
    const venue = await makeVenue();
    const { cameraId, session } = await cameraPhone(venue);
    await expect(mayPublish(onDevice(session), cameraId)).resolves.toBeUndefined();
    const box = await pairDevice(venue, 'PROCESSOR');
    expect((await refusal(() => mayPublish(onDevice(box.session), cameraId))).message).toBe('This device does not run this camera');
    await VenueCameraSourceModel.updateOne({ _id: cameraId }, { $set: { processor_device_id: box.deviceId } });
    await expect(mayPublish(onDevice(box.session), cameraId)).resolves.toBeUndefined();
  });

  it('not a person, another camera’s phone, a manager device or a phone that was removed', async () => {
    const venue = await makeVenue();
    const door = await cameraPhone(venue);
    const patio = await cameraPhone(venue, 'Patio');
    const manager = await pairDevice(venue, 'MANAGER');
    expect(await refusal(() => mayPublish(person(venue.owner), door.cameraId))).toMatchObject({
      code: 'VENUE_DEVICE_FORBIDDEN',
      message: 'Only a paired device runs a camera',
    });
    expect((await refusal(() => mayPublish(onDevice(patio.session), door.cameraId))).message).toBe('This device does not run this camera');
    expect((await refusal(() => mayPublish(onDevice(manager.session), door.cameraId))).message).toBe('This device cannot do that');
    await VenueDeviceModel.updateOne({ _id: door.deviceId }, { $set: { revoked_at: new Date() } });
    expect((await refusal(() => mayPublish(onDevice(door.session), door.cameraId))).code).toBe('VENUE_DEVICE_SESSION_ENDED');
  });

  it('stops when the venue’s plan has ended', async () => {
    const venue = await makeVenue();
    const { cameraId, session } = await cameraPhone(venue);
    await putOnPlan(venue.venueId, 'AI_SMART_PLUS', -1);
    expect((await refusal(() => mayPublish(onDevice(session), cameraId))).code).toBe('VENUE_PLAN_REQUIRED');
  });
});

describe('what a refusal means to the screen', () => {
  it('a camera that is not there is gone; anything else is a refusal', () => {
    expect(stopReasonOf(new GraphQLError('Camera not found', { extensions: { code: 'NOT_FOUND' } }))).toBe('gone');
    expect(stopReasonOf(new GraphQLError('No', { extensions: { code: 'FORBIDDEN' } }))).toBe('refused');
    expect(stopReasonOf(new Error('database down'))).toBe('refused');
  });
});

it('keeps one setting per venue', async () => {
  const venue = await VenueModel.create({ owner_user_id: new Types.ObjectId(), venue_name: 'Brew Lab' });
  await VenueLiveSettingsModel.create({ venue_id: venue._id });
  await expect(VenueLiveSettingsModel.create({ venue_id: venue._id, mode: 'OFF' })).rejects.toMatchObject({ code: 11000 });
});
