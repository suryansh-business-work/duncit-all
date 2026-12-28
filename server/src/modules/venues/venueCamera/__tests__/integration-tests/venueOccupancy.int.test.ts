/**
 * Table occupancy from a table camera against the in-memory database: what
 * happens to each report (applied, unchanged, stale, held by staff, gone),
 * the cleaning task a vacated paid table raises, and the floor stats the
 * owner's reports show.
 */
import { Types } from 'mongoose';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { guest, makeVenue, pairDevice, refusal, seedFoodOrder, setVenueSmartFlags, type SmartVenue } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { VenueStaffTaskModel } from '@modules/venues/venueTable/venueStaffTask.model';
import { VenueTableModel } from '@modules/venues/venueTable/venueTable.model';
import { venueTableResolvers } from '@modules/venues/venueTable/venueTable.resolver';
import { VenueTableEventModel } from '@modules/venues/venueTable/venueTableEvent.model';
import { venueCameraResolvers } from '../../venueCamera.resolver';

const { Query, Mutation } = venueCameraResolvers;
const MINUTE = 60_000;
const ago = (minutes: number) => new Date(Date.now() - minutes * MINUTE).toISOString();

const triangle = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
];

/** A venue's tables watched by a table camera whose counter a camera phone holds. */
async function watchedFloor(venue: SmartVenue, labels: string[], automations: Record<string, boolean> = {}) {
  const tables = [];
  for (const label of labels) {
    tables.push(await venueTableResolvers.Mutation.saveVenueTable({}, { input: { venue_id: venue.venueId, label, seats: 2, automations } }, venue.owner));
  }
  const phone = await pairDevice(venue, 'CAMERA', 'Floor phone');
  const camera = await Mutation.saveVenueCameraSource(
    {},
    { input: { venue_id: venue.venueId, name: 'Floor', kind: 'PHONE', purpose: 'TABLES', capture_device_id: phone.deviceId } as never },
    venue.owner
  );
  await Mutation.setVenueTableZones({}, { id: camera.id, zones: tables.map((table) => ({ table_id: table.id, polygon: triangle })) }, venue.owner);
  await Mutation.claimVenueCameraCounter({}, { id: camera.id, deviceSession: phone.session }, guest());
  const report = (updates: { table_id: string; occupied: unknown; at: string }[]) =>
    Mutation.reportVenueTableOccupancy({}, { deviceSession: phone.session, source_id: camera.id, updates });
  return { tables, report, cameraId: camera.id };
}

/** Put a table in a status as staff would have, a while back. */
const backdate = (tableId: string, status: string, minutes: number, occupiedSince: Date | null = null) =>
  VenueTableModel.updateOne({ _id: tableId }, { $set: { status, status_changed_at: new Date(Date.now() - minutes * MINUTE), occupied_since: occupiedSince } });

beforeAll(async () => {
  await VenueTableModel.init();
  await VenueStaffTaskModel.init();
  await VenueTableEventModel.init();
});

beforeEach(async () => {
  await setVenueSmartFlags(true);
});

afterEach(() => jest.restoreAllMocks());

describe('a table camera reports its tables', () => {
  it('fills a free table, leaves a filled one as it is, and ignores a report older than the last change', async () => {
    const venue = await makeVenue();
    const { tables, report } = await watchedFloor(venue, ['T1', 'T2']);
    await backdate(tables[0].id, 'AVAILABLE', 30);
    await backdate(tables[1].id, 'AVAILABLE', 2);
    const seatedAt = ago(5);
    const results = await report([
      { table_id: tables[0].id, occupied: true, at: seatedAt },
      { table_id: tables[1].id, occupied: true, at: ago(10) },
    ]);
    expect(results).toEqual([
      { table_id: tables[1].id, outcome: 'STALE', status: 'AVAILABLE' },
      { table_id: tables[0].id, outcome: 'APPLIED', status: 'IN_USE' },
    ]);
    expect(await VenueTableModel.findById(tables[0].id).lean()).toMatchObject({ status_source: 'CAMERA', occupied_since: new Date(seatedAt) });
    const event = (await VenueTableEventModel.findOne({ table_id: tables[0].id }).lean())!;
    expect(event).toMatchObject({ kind: 'SEAT_OCCUPIED', source: 'CAMERA', actor_label: 'Floor phone', to_status: 'IN_USE' });
    expect((await report([{ table_id: tables[0].id, occupied: true, at: ago(1) }]))[0].outcome).toBe('UNCHANGED');
  });

  it('never moves a table whose AI switch the owner turned off', async () => {
    const venue = await makeVenue();
    const { tables, report } = await watchedFloor(venue, ['T1']);
    await backdate(tables[0].id, 'AVAILABLE', 30);
    await VenueTableModel.updateOne({ _id: tables[0].id }, { $set: { ai_status_enabled: false } });
    expect(await report([{ table_id: tables[0].id, occupied: true, at: ago(1) }])).toEqual([{ table_id: tables[0].id, outcome: 'STAFF_HOLD', status: 'AVAILABLE' }]);
    expect(await VenueTableEventModel.countDocuments({ table_id: tables[0].id })).toBe(0);
  });

  it('leaves a table staff are cleaning or have reserved alone', async () => {
    const venue = await makeVenue();
    const { tables, report } = await watchedFloor(venue, ['T1', 'T2']);
    await backdate(tables[0].id, 'CLEANING', 30);
    await backdate(tables[1].id, 'RESERVED', 30);
    const results = await report([
      { table_id: tables[0].id, occupied: false, at: ago(1) },
      { table_id: tables[1].id, occupied: true, at: ago(1) },
    ]);
    expect(results.map((row) => [row.outcome, row.status])).toEqual([
      ['STAFF_HOLD', 'CLEANING'],
      ['STAFF_HOLD', 'RESERVED'],
    ]);
  });

  it('frees a vacated table and asks staff to clean it when a paid order was served there', async () => {
    const venue = await makeVenue();
    const { tables, report } = await watchedFloor(venue, ['T1', 'T2', 'T3']);
    const seated = new Date(Date.now() - 50 * MINUTE);
    for (const table of tables) await backdate(table.id, 'IN_USE', 50, seated);
    await seedFoodOrder(venue.venueId, 'T1', { createdAt: new Date(Date.now() - 40 * MINUTE) });
    await seedFoodOrder(venue.venueId, 'T2', { payment: 'PENDING', paidAt: null, createdAt: new Date(Date.now() - 40 * MINUTE) });
    await seedFoodOrder(venue.venueId, 'T3', { createdAt: new Date(Date.now() - 90 * MINUTE) });
    const results = await report(tables.map((table) => ({ table_id: table.id, occupied: false, at: ago(1) })));
    expect(results.map((row) => [row.outcome, row.status])).toEqual([
      ['APPLIED', 'AVAILABLE'],
      ['APPLIED', 'AVAILABLE'],
      ['APPLIED', 'AVAILABLE'],
    ]);
    const tasks = await VenueStaffTaskModel.find().lean();
    expect(tasks.map((task) => [task.table_label, task.kind, task.source])).toEqual([['T1', 'CLEAN_TABLE', 'CAMERA']]);
    const vacated = await VenueTableEventModel.find({ kind: 'SEAT_VACANT' }).lean();
    expect(vacated.map((event) => event.stay_minutes)).toEqual([49, 49, 49]);
  });

  it('looks back six hours for a paid order when the seat time is unknown, and asks for no cleaning when that automation is off', async () => {
    const venue = await makeVenue();
    const floor = await watchedFloor(venue, ['T1']);
    await backdate(floor.tables[0].id, 'IN_USE', 30, null);
    await seedFoodOrder(venue.venueId, 'T1', { createdAt: new Date(Date.now() - 5 * 60 * MINUTE) });
    expect((await floor.report([{ table_id: floor.tables[0].id, occupied: false, at: ago(1) }]))[0].outcome).toBe('APPLIED');
    expect(await VenueStaffTaskModel.countDocuments({ kind: 'CLEAN_TABLE' })).toBe(1);

    const quiet = await makeVenue('Quiet cafe');
    const quietFloor = await watchedFloor(quiet, ['Q1'], { request_cleaning: false });
    await backdate(quietFloor.tables[0].id, 'IN_USE', 30, new Date(Date.now() - 30 * MINUTE));
    await seedFoodOrder(quiet.venueId, 'Q1', { createdAt: new Date(Date.now() - 20 * MINUTE) });
    expect((await quietFloor.report([{ table_id: quietFloor.tables[0].id, occupied: false, at: ago(1) }]))[0].outcome).toBe('APPLIED');
    expect(await VenueStaffTaskModel.countDocuments({ venue_id: new Types.ObjectId(quiet.venueId) })).toBe(0);
  });

  it('answers NOT_FOUND for a watched table that was deleted, and STALE when staff moved it in the same moment', async () => {
    const venue = await makeVenue();
    const { tables, report } = await watchedFloor(venue, ['T1', 'T2']);
    await backdate(tables[1].id, 'AVAILABLE', 30);
    await VenueTableModel.updateOne({ _id: tables[0].id }, { $set: { active: false } });
    jest.spyOn(VenueTableModel, 'findOneAndUpdate').mockResolvedValueOnce(null);
    const results = await report([
      { table_id: tables[0].id, occupied: true, at: ago(2) },
      { table_id: tables[1].id, occupied: true, at: ago(1) },
    ]);
    expect(results).toEqual([
      { table_id: tables[0].id, outcome: 'NOT_FOUND', status: null },
      { table_id: tables[1].id, outcome: 'STALE', status: 'AVAILABLE' },
    ]);
  });

  it('refuses a table the camera does not watch and a bad report', async () => {
    const venue = await makeVenue();
    const { report } = await watchedFloor(venue, ['T1']);
    const stranger = new Types.ObjectId().toHexString();
    expect((await refusal(() => report([{ table_id: stranger, occupied: true, at: ago(1) }]))).fields).toEqual({ updates: 'This camera does not watch that table' });
    expect((await refusal(() => report([]))).message).toBe('Send at least one table');
    expect((await refusal(() => report(Array.from({ length: 101 }, () => ({ table_id: stranger, occupied: true, at: ago(1) }))))).message).toBe(
      'Send at most 100 tables at once'
    );
    expect((await refusal(() => report([{ table_id: stranger, occupied: 'yes', at: ago(1) }]))).message).toBe('Say whether the table is occupied');
  });

  it('answers FEATURE_DISABLED while table monitoring is off', async () => {
    const venue = await makeVenue();
    const { tables, report } = await watchedFloor(venue, ['T1']);
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.TABLE_MONITORING]);
    expect((await refusal(() => report([{ table_id: tables[0].id, occupied: true, at: ago(1) }]))).code).toBe('FEATURE_DISABLED');
  });
});

describe('the floor stats', () => {
  const stats = (venue: SmartVenue, ctx = venue.owner, deviceSession?: string) =>
    Query.venueFloorStats({}, { venue_id: venue.venueId, from: ago(24 * 60), to: ago(0), deviceSession }, ctx);

  it('answers the average stay, the visits, and the tables in use now', async () => {
    const venue = await makeVenue();
    const { tables } = await watchedFloor(venue, ['T1', 'T2', 'T3']);
    await backdate(tables[0].id, 'IN_USE', 5, new Date());
    const venueId = new Types.ObjectId(venue.venueId);
    const tableId = new Types.ObjectId(tables[1].id);
    const row = (stay: number | null, minutesAgo: number) => ({
      venue_id: venueId,
      table_id: tableId,
      kind: 'SEAT_VACANT',
      from_status: 'IN_USE',
      to_status: 'AVAILABLE',
      source: 'CAMERA',
      actor_label: 'Floor phone',
      stay_minutes: stay,
      at: new Date(Date.now() - minutesAgo * MINUTE),
    });
    await VenueTableEventModel.insertMany([row(30, 60), row(45, 120), row(null, 30), row(90, 3 * 24 * 60)]);
    expect(await stats(venue)).toEqual({ average_stay_minutes: 38, visits: 2, tables_in_use: 1, total_tables: 3 });
  });

  it('answers no average when no stay ended in the range', async () => {
    const venue = await makeVenue();
    expect(await stats(venue)).toEqual({ average_stay_minutes: null, visits: 0, tables_in_use: 0, total_tables: 0 });
  });

  it('is for the owner and managers, behind the Reports flag', async () => {
    const venue = await makeVenue();
    const manager = await pairDevice(venue, 'MANAGER');
    const kitchen = await pairDevice(venue, 'KITCHEN');
    expect((await stats(venue, guest(), manager.session)).visits).toBe(0);
    expect((await refusal(() => stats(venue, guest(), kitchen.session))).code).toBe('VENUE_DEVICE_FORBIDDEN');
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.REPORTS]);
    expect((await refusal(() => stats(venue))).code).toBe('FEATURE_DISABLED');
  });
});
