/**
 * The guest's QR sticker and the staff's to-do list against the in-memory
 * database: which table a QR names, "call a staff member" (once per table
 * until staff take it), taking and finishing tasks, a finished cleaning
 * task freeing its table, and the Table QR and Staff tasks flags.
 */
import { Types } from 'mongoose';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { guest, makeVenue, pairDevice, refusal, setVenueSmartFlags, type SmartVenue } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { VenueStaffTaskModel } from '../../venueStaffTask.model';
import { VenueTableModel } from '../../venueTable.model';
import { venueTableResolvers } from '../../venueTable.resolver';
import { raiseStaffTask, recordTableEventOnce } from '../../venueTable.status';
import { VenueTableEventModel } from '../../venueTableEvent.model';

const { Query, Mutation } = venueTableResolvers;

async function table(venue: SmartVenue, label = 'T1', automations: Record<string, boolean> = {}) {
  return Mutation.saveVenueTable({}, { input: { venue_id: venue.venueId, label, seats: 2, automations } }, venue.owner);
}

async function cleaningTask(venue: SmartVenue, tableId: string, status: 'CLEANING' | 'RESERVED' | 'IN_USE' = 'CLEANING') {
  const row = (await VenueTableModel.findByIdAndUpdate(tableId, { $set: { status } }, { new: true }))!;
  const { task } = await raiseStaffTask(row, 'CLEAN_TABLE', 'CAMERA');
  return task._id.toHexString();
}

beforeAll(async () => {
  await VenueTableModel.init();
  await VenueStaffTaskModel.init();
  await VenueTableEventModel.init();
});

beforeEach(async () => {
  await setVenueSmartFlags(true);
});

afterEach(() => jest.restoreAllMocks());

describe('a guest scans a table’s QR', () => {
  it('learns the venue and table, and counts one QR open per table per two minutes', async () => {
    const venue = await makeVenue();
    const t1 = await table(venue, 'T1');
    await Mutation.saveVenueTable({}, { input: { id: t1.id, venue_id: venue.venueId, label: 'T1', area: 'Patio', seats: 2 } }, venue.owner);
    const answer = await Query.venueTableByQr({}, { qr_token: ` ${t1.qr_token} ` });
    expect(answer).toEqual({ venue_id: venue.venueId, venue_name: 'Brew Lab', table_label: 'T1', table_area: 'Patio', can_call_staff: true });
    await Query.venueTableByQr({}, { qr_token: t1.qr_token });
    expect(await VenueTableEventModel.countDocuments({ kind: 'QR_OPENED' })).toBe(1);
  });

  it('answers null for a sticker that no longer works or a venue that has gone, and refuses a token that is not one', async () => {
    const venue = await makeVenue();
    const t1 = await table(venue);
    expect(await Query.venueTableByQr({}, { qr_token: 'A'.repeat(24) })).toBeNull();
    expect(await refusal(() => Query.venueTableByQr({}, { qr_token: 'short' }))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'This table code is not valid' });
    expect((await refusal(() => Query.venueTableByQr({}, { qr_token: 'x'.repeat(16) + '/' }))).code).toBe('BAD_USER_INPUT');
    await VenueModel.deleteOne({ _id: venue.venueId });
    expect(await Query.venueTableByQr({}, { qr_token: t1.qr_token })).toBeNull();
  });

  it('says the guest cannot call staff when the table’s staff calls are off', async () => {
    const venue = await makeVenue();
    const quiet = await table(venue, 'Q1', { notify_staff: false });
    expect((await Query.venueTableByQr({}, { qr_token: quiet.qr_token }))!.can_call_staff).toBe(false);
    expect(await refusal(() => Mutation.callVenueStaff({}, { qr_token: quiet.qr_token }))).toMatchObject({
      code: 'VENUE_STAFF_CALL_OFF',
      message: 'This venue does not take staff calls from the table',
    });
  });
});

describe('a guest calls a staff member', () => {
  it('raises one call for the table however often it is pressed, until staff finish it', async () => {
    const venue = await makeVenue();
    const t1 = await table(venue);
    const first = await Mutation.callVenueStaff({}, { qr_token: t1.qr_token });
    const again = await Mutation.callVenueStaff({}, { qr_token: t1.qr_token });
    expect(first).toMatchObject({ called: true, already_called: false });
    expect(again).toEqual({ called: true, already_called: true, called_at: first.called_at });
    expect(await VenueStaffTaskModel.countDocuments()).toBe(1);
    expect(await VenueTableEventModel.countDocuments({ kind: 'SERVICE_CALLED' })).toBe(1);
    const task = (await VenueStaffTaskModel.findOne().lean())!;
    expect(task).toMatchObject({ kind: 'SERVICE_CALL', source: 'GUEST_QR', status: 'OPEN', table_label: 'T1' });
    await Mutation.completeVenueStaffTask({}, { id: task._id.toHexString() }, venue.owner);
    expect((await Mutation.callVenueStaff({}, { qr_token: t1.qr_token })).already_called).toBe(false);
  });

  it('answers NOT_FOUND for a sticker that no longer works', async () => {
    expect(await refusal(() => Mutation.callVenueStaff({}, { qr_token: 'B'.repeat(20) }))).toMatchObject({ code: 'NOT_FOUND', message: 'This table code is not valid' });
  });

  it('answers FEATURE_DISABLED for both QR calls while Table QR is off', async () => {
    const venue = await makeVenue();
    const t1 = await table(venue);
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.TABLE_QR]);
    expect((await refusal(() => Query.venueTableByQr({}, { qr_token: t1.qr_token }))).code).toBe('FEATURE_DISABLED');
    expect((await refusal(() => Mutation.callVenueStaff({}, { qr_token: t1.qr_token }))).code).toBe('FEATURE_DISABLED');
  });
});

describe('raising a task and writing a history row once', () => {
  it('passes on a failure that is not a clash, and a clash whose open task has meanwhile closed', async () => {
    const venue = await makeVenue();
    const t1 = await table(venue);
    const row = (await VenueTableModel.findById(t1.id))!;
    jest.spyOn(VenueStaffTaskModel, 'create').mockRejectedValueOnce(new Error('write failed'));
    await expect(raiseStaffTask(row, 'SERVICE_CALL', 'STAFF')).rejects.toThrow('write failed');
    const clash = Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
    jest.spyOn(VenueStaffTaskModel, 'create').mockRejectedValueOnce(clash);
    await expect(raiseStaffTask(row, 'SERVICE_CALL', 'STAFF')).rejects.toBe(clash);
    jest.spyOn(VenueTableEventModel, 'create').mockRejectedValueOnce(new Error('event write failed'));
    await expect(
      recordTableEventOnce({ venue_id: row.venue_id, table_id: row._id, kind: 'QR_OPENED', source: 'GUEST', actor_label: 'Guest', dedupe_key: 'k', at: new Date() })
    ).rejects.toThrow('event write failed');
  });
});

describe('the staff’s task list', () => {
  it('lists open and taken tasks oldest first, one status on request, with today’s counts', async () => {
    const venue = await makeVenue();
    const [t1, t2, t3] = [await table(venue, 'T1'), await table(venue, 'T2'), await table(venue, 'T3')];
    await Mutation.callVenueStaff({}, { qr_token: t1.qr_token });
    await Mutation.callVenueStaff({}, { qr_token: t2.qr_token });
    await Mutation.callVenueStaff({}, { qr_token: t3.qr_token });
    const tasks = await VenueStaffTaskModel.find().sort({ created_at: 1 }).lean();
    await Mutation.acceptVenueStaffTask({}, { id: tasks[1]._id.toHexString() }, venue.owner);
    await Mutation.completeVenueStaffTask({}, { id: tasks[2]._id.toHexString() }, venue.owner);
    const other = await makeVenue('Other cafe');
    await Mutation.callVenueStaff({}, { qr_token: (await table(other)).qr_token });

    const list = await Query.venueStaffTasks({}, { venue_id: venue.venueId }, venue.owner);
    expect(list.tasks.map((task) => [task.table_label, task.status])).toEqual([
      ['T1', 'OPEN'],
      ['T2', 'ACCEPTED'],
    ]);
    expect(list.counts).toEqual({ open: 1, accepted: 1, done_today: 1 });
    const done = await Query.venueStaffTasks({}, { venue_id: venue.venueId, status: 'DONE' }, venue.owner);
    expect(done.tasks).toHaveLength(1);
    expect(done.tasks[0]).toMatchObject({ table_label: 'T3', status: 'DONE', done_by: 'Owner', source: 'GUEST_QR' });
    expect(done.tasks[0].done_at).not.toBeNull();
    expect((await refusal(() => Query.venueStaffTasks({}, { venue_id: venue.venueId, status: 'LATE' }, venue.owner))).message).toBe('Choose a task status');
    expect((await refusal(() => Query.venueStaffTasks({}, { venue_id: '1' }, venue.owner))).message).toBe('Choose a venue');
  });

  it('is open to registers but not to kitchens', async () => {
    const venue = await makeVenue();
    const register = await pairDevice(venue, 'REGISTER');
    const kitchen = await pairDevice(venue, 'KITCHEN');
    expect((await Query.venueStaffTasks({}, { venue_id: venue.venueId, deviceSession: register.session }, guest())).counts.open).toBe(0);
    expect((await refusal(() => Query.venueStaffTasks({}, { venue_id: venue.venueId, deviceSession: kitchen.session }, guest()))).code).toBe(
      'VENUE_DEVICE_FORBIDDEN'
    );
  });
});

describe('taking and finishing a task', () => {
  it('lets one person take a task; the second is told someone else has it', async () => {
    const venue = await makeVenue();
    const register = await pairDevice(venue, 'REGISTER', 'Counter');
    const t1 = await table(venue);
    await Mutation.callVenueStaff({}, { qr_token: t1.qr_token });
    const id = (await VenueStaffTaskModel.findOne().lean())!._id.toHexString();
    const taken = await Mutation.acceptVenueStaffTask({}, { id, deviceSession: register.session }, guest());
    expect(taken).toMatchObject({ status: 'ACCEPTED', accepted_by: 'Counter' });
    expect(taken.accepted_at).not.toBeNull();
    expect(await refusal(() => Mutation.acceptVenueStaffTask({}, { id }, venue.owner))).toMatchObject({
      code: 'CONFLICT',
      message: 'Someone else has already taken this task',
    });
    const finished = await Mutation.completeVenueStaffTask({}, { id }, venue.owner);
    expect(finished).toMatchObject({ status: 'DONE', done_by: 'Owner', accepted_by: 'Counter' });
    expect((await refusal(() => Mutation.acceptVenueStaffTask({}, { id }, venue.owner))).message).toBe('This task is already done');
    expect(await refusal(() => Mutation.completeVenueStaffTask({}, { id }, venue.owner))).toMatchObject({ code: 'CONFLICT', message: 'This task is already done' });
    const done = await VenueTableEventModel.find({ kind: 'TASK_DONE' }).lean();
    expect(done.map((event) => event.actor_label)).toEqual(['Owner']);
  });

  it('frees the table when its cleaning task is finished, from Cleaning or In use', async () => {
    const venue = await makeVenue();
    const t1 = await table(venue, 'T1');
    const t2 = await table(venue, 'T2');
    await Mutation.completeVenueStaffTask({}, { id: await cleaningTask(venue, t1.id, 'CLEANING') }, venue.owner);
    await Mutation.completeVenueStaffTask({}, { id: await cleaningTask(venue, t2.id, 'IN_USE') }, venue.owner);
    const rows = await VenueTableModel.find().sort({ label_key: 1 }).lean();
    expect(rows.map((row) => [row.label, row.status, row.status_source])).toEqual([
      ['T1', 'AVAILABLE', 'STAFF'],
      ['T2', 'AVAILABLE', 'STAFF'],
    ]);
  });

  it('keeps a table staff reserved meanwhile, and a deleted one, as they are', async () => {
    const venue = await makeVenue();
    const reserved = await table(venue, 'T1');
    const deleted = await table(venue, 'T2');
    const reservedTask = await cleaningTask(venue, reserved.id, 'RESERVED');
    const deletedTask = await cleaningTask(venue, deleted.id, 'CLEANING');
    await VenueTableModel.updateOne({ _id: deleted.id }, { $set: { active: false } });
    await Mutation.completeVenueStaffTask({}, { id: reservedTask }, venue.owner);
    await Mutation.completeVenueStaffTask({}, { id: deletedTask }, venue.owner);
    expect((await VenueTableModel.findById(reserved.id).lean())!.status).toBe('RESERVED');
    expect((await VenueTableModel.findById(deleted.id).lean())!.status).toBe('CLEANING');
  });

  it('refuses a bad id, an unknown task, and a task of another venue', async () => {
    const venue = await makeVenue();
    const other = await makeVenue('Other cafe');
    await Mutation.callVenueStaff({}, { qr_token: (await table(other)).qr_token });
    const theirs = (await VenueStaffTaskModel.findOne().lean())!._id.toHexString();
    expect((await refusal(() => Mutation.acceptVenueStaffTask({}, { id: 'bad' }, venue.owner))).message).toBe('Choose a task');
    expect((await refusal(() => Mutation.completeVenueStaffTask({}, { id: new Types.ObjectId().toHexString() }, venue.owner))).code).toBe('NOT_FOUND');
    expect((await refusal(() => Mutation.acceptVenueStaffTask({}, { id: theirs }, venue.owner))).code).toBe('FORBIDDEN');
  });

  it('answers FEATURE_DISABLED for the task calls while Staff tasks is off', async () => {
    const venue = await makeVenue();
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.STAFF_TASKS]);
    const id = new Types.ObjectId().toHexString();
    expect((await refusal(() => Query.venueStaffTasks({}, { venue_id: venue.venueId }, venue.owner))).code).toBe('FEATURE_DISABLED');
    expect((await refusal(() => Mutation.acceptVenueStaffTask({}, { id }, venue.owner))).code).toBe('FEATURE_DISABLED');
    expect((await refusal(() => Mutation.completeVenueStaffTask({}, { id }, venue.owner))).code).toBe('FEATURE_DISABLED');
  });
});
