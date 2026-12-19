/**
 * The live view's one setting, AUTO / LOCAL_ONLY / OFF, through its resolvers
 * against the in-memory database: who may read and change it, the change log
 * line, and that people already watching follow it.
 */
import { Types } from 'mongoose';
import { consoleEditors } from '@modules/portals/console-access';
import { EntityChangeLogModel } from '@modules/platform/entityAudit/entityAudit.model';
import { guest, makeVenue, pairDevice, refusal, setVenueSmartFlags, type SmartVenue } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { makeContext } from '@test/harness';
import { venueLiveHub } from '../../venueLive.hub';
import { venueLiveResolvers } from '../../venueLive.resolver';
import { liveModeOf } from '../../venueLive.service';
import { VenueLiveSettingsModel } from '../../venueLiveSettings.model';

const { Query, Mutation } = venueLiveResolvers;

const read = (venue: SmartVenue, ctx = venue.owner, deviceSession?: string) =>
  Query.venueLiveSettings({}, { venue_id: venue.venueId, deviceSession }, ctx);
const choose = (venue: SmartVenue, mode: string, ctx = venue.owner, deviceSession?: string) =>
  Mutation.setVenueLiveMode({}, { venue_id: venue.venueId, mode, deviceSession }, ctx);
const history = async (venue: SmartVenue) =>
  (await EntityChangeLogModel.find({ entity_id: venue.venueId, field: 'venue_smart.live_view' }).sort({ _id: 1 }).lean()).map((line) => [
    line.field_label,
    line.old_value,
    line.new_value,
  ]);

beforeEach(async () => {
  await setVenueSmartFlags(true);
});

it('is automatic, chosen by nobody, until somebody chooses', async () => {
  const venue = await makeVenue();
  expect(await read(venue)).toEqual({ venue_id: venue.venueId, mode: 'AUTO', changed_by: '', updated_at: null });
  expect(await liveModeOf(venue.venueId)).toBe('AUTO');
});

it('is chosen by the owner, with a line in the venue’s change log', async () => {
  const venue = await makeVenue();
  const other = await makeVenue('Other cafe');
  const saved = await choose(venue, 'LOCAL_ONLY');
  expect(saved).toMatchObject({ venue_id: venue.venueId, mode: 'LOCAL_ONLY', changed_by: 'Owner' });
  expect(Date.parse(String(saved.updated_at))).toBeGreaterThan(Date.now() - 60_000);
  expect(await liveModeOf(venue.venueId)).toBe('LOCAL_ONLY');
  expect(await liveModeOf(other.venueId)).toBe('AUTO');
  expect(await history(venue)).toEqual([['Live Camera View', 'Same Wi-Fi first, then the internet', 'Same Wi-Fi only']]);
});

it('can be changed by Duncit staff, who are named in the setting and the log', async () => {
  const venue = await makeVenue();
  await choose(venue, 'LOCAL_ONLY');
  const staff = makeContext({ id: new Types.ObjectId().toHexString(), roles: consoleEditors('VENUE') });
  expect(await choose(venue, 'OFF', staff)).toMatchObject({ mode: 'OFF', changed_by: 'Duncit staff' });
  expect(await read(venue, staff)).toMatchObject({ mode: 'OFF', changed_by: 'Duncit staff' });
  expect((await history(venue))[1]).toEqual(['Live Camera View', 'Same Wi-Fi only', 'Off']);
});

it('can be changed by a manager device, and by no other device, venue or stranger', async () => {
  const venue = await makeVenue();
  const other = await makeVenue('Other cafe');
  const manager = await pairDevice(venue, 'MANAGER', 'Floor manager');
  const camera = await pairDevice(venue, 'CAMERA');
  expect(await choose(venue, 'OFF', guest(), manager.session)).toMatchObject({ mode: 'OFF', changed_by: 'Floor manager' });
  expect((await refusal(() => choose(venue, 'AUTO', guest(), camera.session))).code).toBe('VENUE_DEVICE_FORBIDDEN');
  expect((await refusal(() => choose(other, 'OFF', guest(), manager.session))).code).toBe('VENUE_DEVICE_FORBIDDEN');
  expect((await refusal(() => choose(venue, 'AUTO', other.owner))).code).toBe('FORBIDDEN');
  expect((await refusal(() => read(venue, other.owner))).code).toBe('FORBIDDEN');
  expect((await read(venue)).mode).toBe('OFF');
});

it('writes no change log line when the same choice is saved again', async () => {
  const venue = await makeVenue();
  await choose(venue, 'AUTO');
  expect(await history(venue)).toEqual([]);
  await choose(venue, 'OFF');
  await choose(venue, 'OFF');
  expect(await history(venue)).toHaveLength(1);
  expect(await VenueLiveSettingsModel.countDocuments({ venue_id: venue.venueId })).toBe(1);
});

it('is followed at once by whoever is watching', async () => {
  const venue = await makeVenue();
  const told: unknown[][] = [];
  const viewer = { id: 'viewer', open: true, send: (...sent: unknown[]) => told.push(sent), sendPicture: () => undefined };
  venueLiveHub.watch(viewer, 'door', venue.venueId, 'AUTO');
  await choose(venue, 'LOCAL_ONLY');
  await choose(venue, 'OFF');
  expect(told).toEqual([
    ['state', { camera_id: 'door', online: false, relay_allowed: false, lan: null }],
    ['stopped', { camera_id: 'door', reason: 'off' }],
  ]);
});

it('refuses a mode or a venue that is not one, and answers nothing while cameras are switched off', async () => {
  const venue = await makeVenue();
  expect(await refusal(() => choose(venue, 'EVERYONE'))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'Choose how live pictures travel' });
  expect((await refusal(() => Query.venueLiveSettings({}, { venue_id: 'nope' }, venue.owner))).fields).toEqual({ input: 'Choose a venue' });
  expect(await VenueLiveSettingsModel.countDocuments()).toBe(0);
  await setVenueSmartFlags(false);
  expect((await refusal(() => read(venue))).code).toBe('FEATURE_DISABLED');
  expect((await refusal(() => choose(venue, 'OFF'))).code).toBe('FEATURE_DISABLED');
});
