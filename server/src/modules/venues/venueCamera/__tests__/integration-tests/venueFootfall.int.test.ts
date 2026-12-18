/**
 * Doorway counts against the in-memory database: a camera phone's batches
 * (a replayed batch counts once, even after a half-finished first try), the
 * checks every camera report passes first, stream gaps, and the footfall
 * read the owner's insights show.
 */
import { Types } from 'mongoose';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { guest, makeVenue, pairDevice, refusal, setVenueSmartFlags, type SmartVenue } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { VenueDeviceModel } from '@modules/venues/venueDevice/venueDevice.model';
import { getAppTimeZone } from '@utils/app-time';
import { venueCameraResolvers } from '../../venueCamera.resolver';
import { VenueCameraSourceModel } from '../../venueCameraSource.model';
import { VenueFootfallBatchModel, VenueFootfallHourModel, VenueStreamGapModel } from '../../venueFootfall.model';

const { Query, Mutation } = venueCameraResolvers;
const HOUR = 3_600_000;

const hourStart = (offsetHours = 0) => new Date(Math.floor(Date.now() / HOUR) * HOUR + offsetHours * HOUR);
const at = (offsetHours: number, minutes = 10) => new Date(hourStart(offsetHours).getTime() + minutes * 60_000).toISOString();
const events = (when: string, ins: number, outs = 0) => [
  ...Array.from({ length: ins }, () => ({ at: when, direction: 'IN' })),
  ...Array.from({ length: outs }, () => ({ at: when, direction: 'OUT' })),
];

/** A doorway camera on a camera phone that holds its counter. */
async function countingDoor(venue: SmartVenue, fields: Record<string, unknown> = {}, phone?: { session: string; deviceId: string }) {
  const device = phone ?? (await pairDevice(venue, 'CAMERA', 'Door phone'));
  const source = await Mutation.saveVenueCameraSource(
    {},
    { input: { venue_id: venue.venueId, name: 'Door', kind: 'PHONE', purpose: 'ENTRY', capture_device_id: device.deviceId, ...fields } as never },
    venue.owner
  );
  await Mutation.claimVenueCameraCounter({}, { id: source.id, deviceSession: device.session }, guest());
  return { ...device, sourceId: source.id };
}

const record = (door: { session: string; sourceId: string }, batchId: string, list: unknown[]) =>
  Mutation.recordVenueFootfall({}, { deviceSession: door.session, source_id: door.sourceId, batch_id: batchId, events: list });

const read = (venue: SmartVenue, extra: Record<string, unknown> = {}) =>
  Query.venueFootfall({}, { venue_id: venue.venueId, from: new Date(Date.now() - 6 * HOUR).toISOString(), to: new Date(Date.now() + HOUR).toISOString(), tz: 'UTC', ...extra }, venue.owner);

beforeAll(async () => {
  await VenueFootfallBatchModel.init();
  await VenueFootfallHourModel.init();
  await VenueStreamGapModel.init();
  await VenueCameraSourceModel.init();
});

beforeEach(async () => {
  await setVenueSmartFlags(true);
});

afterEach(() => jest.restoreAllMocks());

describe('a camera phone sends its counts', () => {
  it('adds a batch hour by hour and marks the phone and the camera alive', async () => {
    const venue = await makeVenue();
    const door = await countingDoor(venue);
    const receipt = await record(door, 'batch-0001', [...events(at(-2), 3, 1), ...events(at(-1), 2)]);
    expect(receipt).toEqual({ accepted: true, duplicate: false, in: 5, out: 1 });
    const hours = await VenueFootfallHourModel.find().sort({ hour: 1 }).lean();
    expect(hours.map((row) => [row.hour.toISOString(), row.in, row.out])).toEqual([
      [hourStart(-2).toISOString(), 3, 1],
      [hourStart(-1).toISOString(), 2, 0],
    ]);
    expect((await VenueDeviceModel.findById(door.deviceId).lean())!.last_seen_at).not.toBeNull();
    expect(await VenueCameraSourceModel.findById(door.sourceId).lean()).toMatchObject({ status: 'ONLINE', last_heartbeat_at: expect.any(Date) });
  });

  it('counts a replayed batch once', async () => {
    const venue = await makeVenue();
    const door = await countingDoor(venue);
    await record(door, 'batch-0001', events(at(-1), 4));
    expect(await record(door, 'batch-0001', events(at(-1), 4))).toEqual({ accepted: false, duplicate: true, in: 4, out: 0 });
    expect((await VenueFootfallHourModel.findOne().lean())!.in).toBe(4);
  });

  it('finishes a half-applied batch on its replay without adding an hour twice', async () => {
    const venue = await makeVenue();
    const door = await countingDoor(venue);
    const real = VenueFootfallHourModel.updateOne.bind(VenueFootfallHourModel);
    let calls = 0;
    jest.spyOn(VenueFootfallHourModel, 'updateOne').mockImplementation(((...args: Parameters<typeof real>) => {
      calls += 1;
      return calls === 2 ? Promise.reject(new Error('connection lost')) : real(...args);
    }) as never);
    const batch = [...events(at(-3), 2), ...events(at(-2), 3)];
    await expect(record(door, 'batch-half', batch)).rejects.toThrow('connection lost');
    jest.restoreAllMocks();
    expect(await record(door, 'batch-half', batch)).toMatchObject({ duplicate: true, in: 5 });
    const hours = await VenueFootfallHourModel.find().sort({ hour: 1 }).lean();
    expect(hours.map((row) => row.in)).toEqual([2, 3]);
  });

  it('adds to the winner’s hour when two batches race to create it, and passes on other failures', async () => {
    const venue = await makeVenue();
    const door = await countingDoor(venue);
    await record(door, 'batch-first', events(at(-1), 1));
    jest.spyOn(VenueFootfallHourModel, 'updateOne').mockImplementationOnce((() => Promise.reject(Object.assign(new Error('E11000'), { code: 11000 }))) as never);
    await record(door, 'batch-second', events(at(-1), 2));
    expect((await VenueFootfallHourModel.findOne().lean())!.in).toBe(3);
    jest.spyOn(VenueFootfallBatchModel, 'create').mockRejectedValueOnce(new Error('disk full'));
    await expect(record(door, 'batch-third', events(at(-1), 1))).rejects.toThrow('disk full');
  });

  it('refuses a bad batch, field by field', async () => {
    const venue = await makeVenue();
    const door = await countingDoor(venue);
    expect((await refusal(() => record(door, 'short', events(at(-1), 1)))).fields).toEqual({ batch_id: 'Name the batch with 8 to 64 letters, numbers, - or _' });
    expect((await refusal(() => record(door, 'batch-0001', []))).message).toBe('Send at least one count');
    expect((await refusal(() => record(door, 'batch-0001', events(at(-1), 1001)))).message).toBe('Send at most 1000 counts at once');
    expect((await refusal(() => record(door, 'batch-0001', [{ at: at(-1), direction: 'UP' }]))).fields).toEqual({ 'events.0.direction': 'Choose IN or OUT' });
    expect((await refusal(() => record(door, 'batch-0001', [{ at: 'soon', direction: 'IN' }]))).message).toBe('Enter when it happened (a count)');
    expect((await refusal(() => record(door, 'batch-0001', events(new Date(Date.now() + 10 * 60_000).toISOString(), 1)))).message).toBe(
      'The time of a count is outside what a device may report'
    );
    expect((await refusal(() => record(door, 'batch-0001', events(new Date(Date.now() - 8 * 24 * HOUR).toISOString(), 1)))).message).toBe(
      'The time of a count is outside what a device may report'
    );
  });
});

describe('what every camera report checks first', () => {
  it('needs a camera device of the camera’s own venue', async () => {
    const venue = await makeVenue();
    const door = await countingDoor(venue);
    const register = await pairDevice(venue, 'REGISTER');
    expect((await refusal(() => record({ session: register.session, sourceId: door.sourceId }, 'batch-0001', events(at(-1), 1)))).code).toBe(
      'VENUE_DEVICE_FORBIDDEN'
    );
    const other = await makeVenue('Other cafe');
    const theirs = await pairDevice(other, 'CAMERA');
    expect(await refusal(() => record({ session: theirs.session, sourceId: door.sourceId }, 'batch-0001', events(at(-1), 1)))).toMatchObject({
      code: 'NOT_FOUND',
      message: 'Camera not found',
    });
    expect((await refusal(() => record({ session: 'nope', sourceId: door.sourceId }, 'batch-0001', events(at(-1), 1)))).code).toBe('VENUE_DEVICE_SESSION_ENDED');
  });

  it('refuses a camera that watches something else, a paused one, and one whose counter the device does not hold', async () => {
    const venue = await makeVenue();
    const door = await countingDoor(venue);
    const tables = await countingDoor(venue, { name: 'Tables', purpose: 'TABLES' }, door);
    expect((await refusal(() => record({ ...door, sourceId: tables.sourceId }, 'batch-0001', events(at(-1), 1)))).fields).toEqual({
      source_id: 'This camera does not count a doorway',
    });
    expect(
      (await refusal(() => Mutation.reportVenueTableOccupancy({}, { deviceSession: door.session, source_id: door.sourceId, updates: [{ table_id: door.sourceId, occupied: true, at: at(0, 0) }] })))
        .fields
    ).toEqual({ source_id: 'This camera does not watch tables' });
    await Mutation.setVenueCameraStatus({}, { id: door.sourceId, status: 'PAUSED' }, venue.owner);
    expect(await refusal(() => record(door, 'batch-0001', events(at(-1), 1)))).toMatchObject({ code: 'VENUE_CAMERA_PAUSED', message: 'This camera is paused' });
    await Mutation.setVenueCameraStatus({}, { id: door.sourceId, status: 'ONLINE' }, venue.owner);
    await Mutation.releaseVenueCameraCounter({}, { id: door.sourceId }, venue.owner);
    expect(await refusal(() => record(door, 'batch-0001', events(at(-1), 1)))).toMatchObject({
      code: 'VENUE_CAMERA_LEASE_HELD',
      message: 'Claim the counter of this camera first',
    });
  });

  it('answers FEATURE_DISABLED for a phone camera while phone cameras are off', async () => {
    const venue = await makeVenue();
    const door = await countingDoor(venue);
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.PHONE_CAMERAS]);
    expect((await refusal(() => record(door, 'batch-0001', events(at(-1), 1)))).code).toBe('FEATURE_DISABLED');
  });
});

describe('stream gaps', () => {
  it('stores a gap once, stretching it on a retry, and marks the read as stale', async () => {
    const venue = await makeVenue();
    const door = await countingDoor(venue);
    const gap = (from: string, to: string) => Mutation.reportVenueStreamGap({}, { deviceSession: door.session, source_id: door.sourceId, from, to });
    expect(await gap(at(-2, 0), at(-2, 20))).toBe(true);
    expect(await gap(at(-2, 0), at(-2, 40))).toBe(true);
    expect(await gap(at(-2, 0), at(-2, 30))).toBe(true);
    const rows = await VenueStreamGapModel.find().lean();
    expect(rows.map((row) => [row.from.toISOString(), row.to.toISOString()])).toEqual([[at(-2, 0), at(-2, 40)]]);
    const footfall = await read(venue);
    expect(footfall).toMatchObject({ stale: true, gaps: [{ source_id: door.sourceId, from: at(-2, 0), to: at(-2, 40) }] });
  });

  it('refuses a gap that ends before it starts or lasts more than a day', async () => {
    const venue = await makeVenue();
    const door = await countingDoor(venue);
    const gap = (from: string, to: string) => Mutation.reportVenueStreamGap({}, { deviceSession: door.session, source_id: door.sourceId, from, to });
    const message = 'A gap ends after it starts and lasts at most 24 hours';
    expect((await refusal(() => gap(at(-1, 30), at(-1, 10)))).fields).toEqual({ to: message });
    expect((await refusal(() => gap(at(-30), at(-1)))).fields).toEqual({ to: message });
  });
});

describe('the footfall read', () => {
  it('sums the main entry cameras by hour, with the busiest hour and the people inside now', async () => {
    const venue = await makeVenue();
    const main = await countingDoor(venue, { area: 'Front', is_primary: true });
    const side = await countingDoor(venue, { name: 'Side', area: 'Side' });
    await record(main, 'batch-main1', [...events(at(-3), 5), ...events(at(-2), 2, 4), ...events(new Date().toISOString(), 5, 2)]);
    await record(side, 'batch-side1', events(at(-2), 9));

    const footfall = await read(venue);
    expect(footfall.source_ids).toEqual([main.sourceId]);
    expect(footfall.hourly).toEqual([
      { hour: hourStart(-3).toISOString(), local_hour: hourStart(-3).getUTCHours(), in: 5, out: 0 },
      { hour: hourStart(-2).toISOString(), local_hour: hourStart(-2).getUTCHours(), in: 2, out: 4 },
      { hour: hourStart(0).toISOString(), local_hour: hourStart(0).getUTCHours(), in: 5, out: 2 },
    ]);
    // Inside now counts today's hours only (UTC here): the earlier hours count too when the day began more than three hours ago.
    const startOfToday = new Date(new Date().toISOString().slice(0, 10)).getTime();
    const today = [[-3, 5, 0], [-2, 2, 4], [0, 5, 2]].filter(([offset]) => hourStart(offset).getTime() >= startOfToday);
    const insideNow = Math.max(0, today.reduce((sum, [, ins, outs]) => sum + ins - outs, 0));
    expect(footfall).toMatchObject({ total_in: 12, total_out: 6, inside_now: insideNow, stale: false, gaps: [], time_zone: 'UTC' });
    expect(footfall.peak_hour!.hour).toBe(hourStart(-3).toISOString());

    expect((await read(venue, { source_id: side.sourceId })).total_in).toBe(9);
  });

  it('splits counts at India’s own midnight and hours (+5:30), not UTC’s', async () => {
    // 00:30 on 18 Dec in Kolkata. Only the clock is faked: the database driver keeps its real timers.
    jest.useFakeTimers({ now: new Date('2026-12-17T19:00:00.000Z'), doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'hrtime', 'performance'] });
    try {
      const venue = await makeVenue();
      const door = await countingDoor(venue);
      // 23:50 on 17 Dec in Kolkata: yesterday. 00:10 on 18 Dec: today. Both fall in the same UTC hour (18:00).
      await record(door, 'batch-ist001', [...events('2026-12-17T18:20:00.000Z', 4), ...events('2026-12-17T18:40:00.000Z', 2, 1)]);
      const footfall = await read(venue, { from: '2026-12-17T17:00:00.000Z', to: '2026-12-17T20:00:00.000Z', tz: 'Asia/Kolkata' });
      expect(footfall.hourly).toEqual([
        { hour: '2026-12-17T17:30:00.000Z', local_hour: 23, in: 4, out: 0 },
        { hour: '2026-12-17T18:30:00.000Z', local_hour: 0, in: 2, out: 1 },
      ]);
      expect(footfall).toMatchObject({ total_in: 6, total_out: 1, inside_now: 1, time_zone: 'Asia/Kolkata' });
    } finally {
      jest.useRealTimers();
    }
  });

  it('sums every entry camera when none is main, never shows fewer than nobody inside, and reads in the app’s time zone by default', async () => {
    const venue = await makeVenue();
    const a = await countingDoor(venue, { name: 'A' });
    const b = await countingDoor(venue, { name: 'B' });
    await record(a, 'batch-a0001', events(new Date().toISOString(), 1, 3));
    await record(b, 'batch-b0001', events(new Date().toISOString(), 1));
    const footfall = await read(venue, { tz: null });
    expect(footfall.source_ids.sort()).toEqual([a.sourceId, b.sourceId].sort());
    expect(footfall).toMatchObject({ total_in: 2, total_out: 3, inside_now: 0, time_zone: getAppTimeZone() });
  });

  it('answers nothing counted for a venue with no entry camera', async () => {
    const venue = await makeVenue();
    expect(await read(venue)).toMatchObject({ total_in: 0, total_out: 0, inside_now: 0, hourly: [], peak_hour: null, source_ids: [] });
  });

  it('refuses a bad range or time zone, and devices without insights', async () => {
    const venue = await makeVenue();
    const manager = await pairDevice(venue, 'MANAGER');
    const register = await pairDevice(venue, 'REGISTER');
    expect((await refusal(() => read(venue, { tz: 'Mars/Olympus' }))).message).toBe('Choose a valid time zone');
    const message = 'Choose a range of at most 92 days that ends after it starts';
    expect((await refusal(() => read(venue, { to: new Date(Date.now() - 7 * HOUR).toISOString() }))).fields).toEqual({ to: message });
    expect((await refusal(() => read(venue, { from: new Date(Date.now() - 93 * 24 * HOUR).toISOString() }))).fields).toEqual({ to: message });
    expect((await refusal(() => read(venue, { source_id: 'x' }))).message).toBe('Choose a camera');
    const asDevice = (session: string) =>
      Query.venueFootfall({}, { venue_id: venue.venueId, from: new Date(Date.now() - HOUR).toISOString(), to: new Date().toISOString(), deviceSession: session }, guest());
    expect((await asDevice(manager.session)).total_in).toBe(0);
    expect((await refusal(() => asDevice(register.session))).code).toBe('VENUE_DEVICE_FORBIDDEN');
  });

  it('answers FEATURE_DISABLED for counts, gaps and the read while footfall is off', async () => {
    const venue = await makeVenue();
    const door = await countingDoor(venue);
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.FOOTFALL]);
    expect((await refusal(() => record(door, 'batch-0001', events(at(-1), 1)))).code).toBe('FEATURE_DISABLED');
    expect((await refusal(() => Mutation.reportVenueStreamGap({}, { deviceSession: door.session, source_id: door.sourceId, from: at(-1, 0), to: at(-1, 5) }))).code).toBe(
      'FEATURE_DISABLED'
    );
    expect((await refusal(() => read(venue))).code).toBe('FEATURE_DISABLED');
    expect(await VenueFootfallBatchModel.countDocuments({ source_id: new Types.ObjectId(door.sourceId) })).toBe(0);
  });
});
