/**
 * The floor plan against the in-memory database: adding and changing
 * tables, the floor tabs and counts, a table's page with its history, staff
 * moving a table's status, the QR each sticker carries, and the Tables flag.
 */
import { Types } from 'mongoose';
import { EntityChangeLogModel } from '@modules/platform/entityAudit/entityAudit.model';
import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { guest, makeVenue, pairDevice, refusal, seedFoodOrder, setVenueSmartFlags, type SmartVenue } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { VenueModel } from '@modules/venues/venue/venue.model';
import type { PosOrderStatus } from '@modules/venues/venuePos/venuePos.constants';
import { VenuePosOrderModel } from '@modules/venues/venuePos/venuePosOrder.model';
import { VenueStaffTaskModel } from '../../venueStaffTask.model';
import { VenueTableModel } from '../../venueTable.model';
import { venueTableResolvers } from '../../venueTable.resolver';
import { applyTableStatus } from '../../venueTable.status';
import { VenueTableEventModel } from '../../venueTableEvent.model';

const { Query, Mutation } = venueTableResolvers;

type TableFields = { label?: string; area?: string; floor?: string; seats?: number; sort?: number; automations?: Record<string, boolean | null> };

const save = (venue: SmartVenue, fields: TableFields & { id?: string } = {}, session?: string, ctx = venue.owner) =>
  Mutation.saveVenueTable({}, { input: { venue_id: venue.venueId, label: 'T1', seats: 4, ...fields }, deviceSession: session }, ctx);

beforeAll(async () => {
  await VenueTableModel.init();
  await VenueStaffTaskModel.init();
  await VenueTableEventModel.init();
});

beforeEach(async () => {
  await setVenueSmartFlags(true);
});

afterEach(() => jest.restoreAllMocks());

describe('adding and changing tables', () => {
  it('adds a table with its own QR, every automation on, and status Available', async () => {
    const venue = await makeVenue();
    const table = await save(venue, { label: ' T1 ', area: ' Patio ', floor: 'Ground', seats: 4, sort: 2 });
    expect(table).toMatchObject({
      venue_id: venue.venueId,
      label: 'T1',
      area: 'Patio',
      floor: 'Ground',
      seats: 4,
      sort: 2,
      status: 'AVAILABLE',
      status_source: 'STAFF',
      occupied_since: null,
      active: true,
      automations: { send_paid_to_kitchen: true, notify_staff: true, request_cleaning: true },
      open_tasks: [],
    });
    expect(table.qr_token).toMatch(/^[A-Za-z0-9_-]{24}$/);
  });

  it('changes a table, merging only the automations sent, and keeps its status and QR', async () => {
    const venue = await makeVenue();
    const table = await save(venue, { sort: 7, automations: { notify_staff: false } });
    await Mutation.setVenueTableStatus({}, { id: table.id, status: 'RESERVED' }, venue.owner);
    const changed = await save(venue, { id: table.id, label: 'T2', seats: 6, automations: { request_cleaning: false, notify_staff: null } });
    expect(changed).toMatchObject({ id: table.id, label: 'T2', seats: 6, status: 'RESERVED', qr_token: table.qr_token, area: '', sort: 7 });
    expect(changed.automations).toEqual({ send_paid_to_kitchen: true, notify_staff: false, request_cleaning: false });
    expect((await save(venue, { id: table.id, label: 'T2', sort: 0 })).sort).toBe(0);
    expect((await save(venue, { label: 'T3' })).sort).toBe(0);
  });

  it('refuses a second table with the same name, whatever the case, but frees the name once deleted', async () => {
    const venue = await makeVenue();
    const first = await save(venue, { label: 'Window 1' });
    expect(await refusal(() => save(venue, { label: 'window 1' }))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'There is already a table called window 1' });
    const second = await save(venue, { label: 'Window 2' });
    expect((await refusal(() => save(venue, { id: second.id, label: 'WINDOW 1' }))).message).toBe('There is already a table called WINDOW 1');
    await Mutation.deleteVenueTable({}, { id: first.id }, venue.owner);
    expect((await save(venue, { label: 'Window 1' })).label).toBe('Window 1');
    const other = await makeVenue('Other cafe');
    expect((await save(other, { label: 'Window 2' })).label).toBe('Window 2');
  });

  it('refuses bad fields one by one', async () => {
    const venue = await makeVenue();
    expect(await refusal(() => save(venue, { label: '  ' }))).toMatchObject({ code: 'BAD_USER_INPUT', fields: { label: 'Name the table' } });
    expect((await refusal(() => save(venue, { label: 'T'.repeat(21) }))).message).toBe('Use at most 20 characters for the table name');
    expect((await refusal(() => save(venue, { label: '#1' }))).message).toBe('Use letters, numbers, spaces, - or _ for the table name');
    expect((await refusal(() => save(venue, { seats: 0 }))).message).toBe('A table has at least 1 seat');
    expect((await refusal(() => save(venue, { seats: 51 }))).message).toBe('A table has at most 50 seats');
    expect((await refusal(() => save(venue, { seats: 2.5 }))).message).toBe('Enter a whole number of seats');
    expect((await refusal(() => save(venue, { area: 'a'.repeat(41) }))).fields).toEqual({ area: 'Use at most 40 characters for the area' });
    expect((await refusal(() => save(venue, { floor: 'f'.repeat(41) }))).fields).toEqual({ floor: 'Use at most 40 characters for the floor' });
    expect((await refusal(() => save(venue, { sort: 1.5 }))).fields).toEqual({ sort: 'Enter a whole number for the order' });
    expect((await refusal(() => save(venue, { id: 'nope' }))).fields).toEqual({ id: 'Choose a table' });
    expect((await refusal(() => Mutation.saveVenueTable({}, { input: { venue_id: 'x', label: 'T1', seats: 2 } }, venue.owner))).fields).toEqual({
      venue_id: 'Choose a venue',
    });
  });

  it('answers NOT_FOUND for a table that is not this venue’s, and passes on a failure that is not a clash', async () => {
    const venue = await makeVenue();
    const other = await makeVenue('Other cafe');
    const theirs = await save(other);
    expect((await refusal(() => save(venue, { id: theirs.id }))).code).toBe('NOT_FOUND');
    jest.spyOn(VenueTableModel, 'create').mockRejectedValueOnce(new Error('disk full'));
    await expect(save(venue)).rejects.toThrow('disk full');
  });

  it('is for the owner or a manager device — a register may not add tables', async () => {
    const venue = await makeVenue();
    const manager = await pairDevice(venue, 'MANAGER');
    const register = await pairDevice(venue, 'REGISTER');
    expect((await save(venue, { label: 'M1' }, manager.session, guest())).label).toBe('M1');
    expect(await refusal(() => save(venue, { label: 'R1' }, register.session, guest()))).toMatchObject({ code: 'VENUE_DEVICE_FORBIDDEN' });
    const elsewhere = await makeVenue('Elsewhere');
    expect(await refusal(() => save(venue, {}, undefined, elsewhere.owner))).toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('the floor plan', () => {
  it('lists live tables floor by floor with counts, floor tabs and each table’s open tasks', async () => {
    const venue = await makeVenue();
    const t1 = await save(venue, { label: 'T1', floor: 'Ground', sort: 2 });
    const t2 = await save(venue, { label: 'T2', floor: 'Ground', sort: 1 });
    await save(venue, { label: 'R1', floor: 'Roof' });
    await save(venue, { label: 'Bar' });
    const gone = await save(venue, { label: 'Old', floor: 'Basement' });
    await Mutation.deleteVenueTable({}, { id: gone.id }, venue.owner);
    await Mutation.setVenueTableStatus({}, { id: t1.id, status: 'IN_USE' }, venue.owner);
    await Mutation.setVenueTableStatus({}, { id: t2.id, status: 'CLEANING' }, venue.owner);
    await Mutation.callVenueStaff({}, { qr_token: t1.qr_token });

    const all = await Query.venueTables({}, { venue_id: venue.venueId }, venue.owner);
    expect(all.tables.map((table) => table.label)).toEqual(['Bar', 'T2', 'T1', 'R1']);
    expect(all.counts).toEqual({ total: 4, available: 2, in_use: 1, cleaning: 1, reserved: 0 });
    expect(all.floors).toEqual(['Ground', 'Roof']);
    expect(all.tables.find((table) => table.id === t1.id)!.open_tasks).toEqual(['SERVICE_CALL']);

    const ground = await Query.venueTables({}, { venue_id: venue.venueId, floor: ' Ground ' }, venue.owner);
    expect(ground.tables.map((table) => table.label)).toEqual(['T2', 'T1']);
    expect(ground.counts.total).toBe(2);
    expect(ground.floors).toEqual(['Ground', 'Roof']);
  });

  it('is open to every device that sees tables, but not to a camera', async () => {
    const venue = await makeVenue();
    await save(venue);
    const kitchen = await pairDevice(venue, 'KITCHEN');
    const camera = await pairDevice(venue, 'CAMERA');
    expect((await Query.venueTables({}, { venue_id: venue.venueId, deviceSession: kitchen.session }, guest())).counts.total).toBe(1);
    expect((await refusal(() => Query.venueTables({}, { venue_id: venue.venueId, deviceSession: camera.session }, guest()))).code).toBe(
      'VENUE_DEVICE_FORBIDDEN'
    );
    expect((await refusal(() => Query.venueTables({}, { venue_id: 'nope' }, venue.owner))).fields).toEqual({ input: 'Choose a venue' });
    expect((await refusal(() => Query.venueTables({}, { venue_id: venue.venueId, floor: 'f'.repeat(41) }, venue.owner))).code).toBe('BAD_USER_INPUT');
  });
});

describe('a table’s page', () => {
  it('shows the table with its history: status changes, the QR, calls, and the orders placed and paid at it', async () => {
    const venue = await makeVenue();
    const table = await save(venue, { label: 'T4' });
    await save(venue, { label: 'T5' });
    const hourAgo = new Date(Date.now() - 60 * 60_000);
    await seedFoodOrder(venue.venueId, 'T4', { createdAt: hourAgo, paidAt: new Date(hourAgo.getTime() + 60_000) });
    await seedFoodOrder(venue.venueId, 'T4', { payment: 'PENDING', paidAt: null, createdAt: new Date(hourAgo.getTime() + 5 * 60_000) });
    await seedFoodOrder(venue.venueId, 'T4', { payment: 'FAILED', paidAt: new Date(), createdAt: new Date(hourAgo.getTime() + 6 * 60_000) });
    await seedFoodOrder(venue.venueId, 'T5', { createdAt: hourAgo });
    await Query.venueTableByQr({}, { qr_token: table.qr_token });
    await Mutation.setVenueTableStatus({}, { id: table.id, status: 'IN_USE' }, venue.owner);

    const page = await Query.venueTable({}, { id: table.id }, venue.owner);
    expect(page).toMatchObject({ id: table.id, label: 'T4', status: 'IN_USE', open_tasks: [] });
    expect(page.history.map((row) => row.kind)).toEqual(['STATUS_CHANGED', 'QR_OPENED', 'ORDER_PLACED', 'ORDER_PLACED', 'ORDER_PAID', 'ORDER_PLACED']);
    expect(page.history[0]).toMatchObject({ from_status: 'AVAILABLE', to_status: 'IN_USE', source: 'STAFF', actor_label: 'Owner', order_no: null });
    expect(page.history[4]).toMatchObject({ source: 'ORDER', order_no: expect.stringMatching(/^FOOD-S/), stay_minutes: null });
  });

  it('names the newest bill still open or held at the table, and no paid, voided or other table’s bill', async () => {
    const venue = await makeVenue();
    const table = await save(venue, { label: 'T6' });
    const other = await save(venue, { label: 'T7' });
    const bill = (tableId: string, order_no: string, status: PosOrderStatus, total_paise: number, minute: number) =>
      VenuePosOrderModel.create({
        venue_id: new Types.ObjectId(venue.venueId),
        order_no,
        client_op_id: order_no,
        type: 'DINE_IN',
        table_id: new Types.ObjectId(tableId),
        register_id: new Types.ObjectId(),
        shift_id: new Types.ObjectId(),
        subtotal_paise: total_paise,
        taxable_paise: total_paise,
        total_paise,
        status,
        created_at: new Date(Date.UTC(2026, 11, 18, 9, minute)),
      });
    const open = async (session?: string) => (await Query.venueTable({}, { id: table.id, deviceSession: session }, session ? guest() : venue.owner)).open_order;
    expect(await open()).toBeNull();

    await bill(table.id, 'A1', 'OPEN', 10000, 1);
    const held = await bill(table.id, 'A2', 'HELD', 25000, 2);
    await bill(table.id, 'A3', 'PAID', 30000, 3);
    await bill(table.id, 'A4', 'VOID', 40000, 4);
    await bill(other.id, 'B1', 'OPEN', 50000, 5);
    const expected = { id: held._id.toHexString(), order_no: 'A2', status: 'HELD', total_paise: 25000 };
    expect(await open()).toEqual(expected);

    const register = await pairDevice(venue, 'REGISTER');
    const kitchen = await pairDevice(venue, 'KITCHEN');
    expect(await open(register.session)).toEqual(expected);
    // A kitchen screen sees the table, not its bill.
    expect(await open(kitchen.session)).toBeNull();
  });

  it('answers NOT_FOUND for a deleted table and refuses a bad id', async () => {
    const venue = await makeVenue();
    const table = await save(venue);
    await Mutation.deleteVenueTable({}, { id: table.id }, venue.owner);
    expect((await refusal(() => Query.venueTable({}, { id: table.id }, venue.owner))).code).toBe('NOT_FOUND');
    expect((await refusal(() => Query.venueTable({}, { id: 'x' }, venue.owner))).fields).toEqual({ input: 'Choose a table' });
  });
});

describe('staff move a table’s status', () => {
  it('records who moved it, how long a stay was, and a line in the venue’s change log', async () => {
    const venue = await makeVenue();
    const register = await pairDevice(venue, 'REGISTER', 'Counter');
    const table = await save(venue, { label: 'T7' });
    const seated = await Mutation.setVenueTableStatus({}, { id: table.id, status: 'IN_USE', deviceSession: register.session }, guest());
    expect(seated).toMatchObject({ status: 'IN_USE', status_source: 'STAFF' });
    expect(seated.occupied_since).not.toBeNull();
    await VenueTableModel.updateOne({ _id: table.id }, { $set: { occupied_since: new Date(Date.now() - 45 * 60_000) } });
    const cleaning = await Mutation.setVenueTableStatus({}, { id: table.id, status: 'CLEANING', deviceSession: register.session }, guest());
    expect(cleaning.occupied_since).toBeNull();
    const events = await VenueTableEventModel.find({ table_id: table.id }).sort({ at: 1 }).lean();
    expect(events.map((event) => [event.kind, event.to_status, event.actor_label, event.stay_minutes])).toEqual([
      ['STATUS_CHANGED', 'IN_USE', 'Counter', null],
      ['STATUS_CHANGED', 'CLEANING', 'Counter', 45],
    ]);
    const log = await EntityChangeLogModel.findOne({ entity_id: venue.venueId, field: 'venue_smart.table_status', old_value: 'T7: IN_USE' }).lean();
    expect(log).toMatchObject({ field_label: 'Table Status Override', new_value: 'T7: CLEANING (by Counter)' });
  });

  it('does nothing for the status the table already has', async () => {
    const venue = await makeVenue();
    const table = await save(venue);
    expect((await Mutation.setVenueTableStatus({}, { id: table.id, status: 'AVAILABLE' }, venue.owner)).status).toBe('AVAILABLE');
    expect(await VenueTableEventModel.countDocuments()).toBe(0);
  });

  it('closes the cleaning task when a table is set Available, but not a guest’s call', async () => {
    const venue = await makeVenue();
    const table = await save(venue);
    await Mutation.setVenueTableStatus({}, { id: table.id, status: 'CLEANING' }, venue.owner);
    const tableRow = await VenueTableModel.findById(table.id).lean();
    await VenueStaffTaskModel.create({ venue_id: tableRow!.venue_id, table_id: tableRow!._id, table_label: 'T1', kind: 'CLEAN_TABLE', source: 'CAMERA' });
    await Mutation.callVenueStaff({}, { qr_token: table.qr_token });
    await Mutation.setVenueTableStatus({}, { id: table.id, status: 'AVAILABLE' }, venue.owner);
    const tasks = await VenueStaffTaskModel.find().sort({ kind: 1 }).lean();
    expect(tasks.map((task) => [task.kind, task.status, task.done_by])).toEqual([
      ['CLEAN_TABLE', 'DONE', 'Owner'],
      ['SERVICE_CALL', 'OPEN', ''],
    ]);
  });

  it('answers CONFLICT when someone else moved the table first, and refuses an unknown status', async () => {
    const venue = await makeVenue();
    const table = await save(venue);
    jest.spyOn(VenueTableModel, 'findOneAndUpdate').mockResolvedValueOnce(null);
    expect(await refusal(() => Mutation.setVenueTableStatus({}, { id: table.id, status: 'IN_USE' }, venue.owner))).toMatchObject({
      code: 'CONFLICT',
      message: 'This table just changed — refresh and try again',
    });
    expect((await refusal(() => Mutation.setVenueTableStatus({}, { id: table.id, status: 'DIRTY' }, venue.owner))).message).toBe('Choose a table status');
  });

  it('is refused to a kitchen device', async () => {
    const venue = await makeVenue();
    const kitchen = await pairDevice(venue, 'KITCHEN');
    const table = await save(venue);
    expect((await refusal(() => Mutation.setVenueTableStatus({}, { id: table.id, status: 'IN_USE', deviceSession: kitchen.session }, guest()))).code).toBe(
      'VENUE_DEVICE_FORBIDDEN'
    );
  });

  it('counts a stay as 0 minutes when the clock reads earlier than the seat filled, and none when the fill time is unknown', async () => {
    const venue = await makeVenue();
    const table = await save(venue);
    const row = (await VenueTableModel.findById(table.id))!;
    const later = new Date(Date.now() + 60_000);
    await VenueTableModel.updateOne({ _id: row._id }, { $set: { status: 'IN_USE', occupied_since: later } });
    const seated = (await VenueTableModel.findById(table.id))!;
    await applyTableStatus(seated, { to: 'CLEANING', source: 'CAMERA', actorLabel: 'Door camera', at: new Date(), kind: 'SEAT_VACANT' });
    await VenueTableModel.updateOne({ _id: row._id }, { $set: { status: 'IN_USE', occupied_since: null } });
    const unknown = (await VenueTableModel.findById(table.id))!;
    await applyTableStatus(unknown, { to: 'AVAILABLE', source: 'STAFF', actorLabel: 'Owner', at: new Date(), kind: 'STATUS_CHANGED' });
    const stays = await VenueTableEventModel.find({ table_id: row._id }).sort({ _id: 1 }).lean();
    expect(stays.map((event) => event.stay_minutes)).toEqual([0, null]);
  });
});

describe('deleting a table and its QR', () => {
  it('takes the table off the plan, closes its open tasks and keeps its history', async () => {
    const venue = await makeVenue();
    const table = await save(venue);
    await Mutation.callVenueStaff({}, { qr_token: table.qr_token });
    expect(await Mutation.deleteVenueTable({}, { id: table.id }, venue.owner)).toBe(true);
    expect(await VenueTableModel.findById(table.id).lean()).toMatchObject({ active: false });
    expect(await VenueStaffTaskModel.findOne().lean()).toMatchObject({ status: 'DONE', open: false, done_by: 'Owner' });
    expect(await VenueTableEventModel.countDocuments({ table_id: table.id })).toBe(1);
    expect(await Query.venueTableByQr({}, { qr_token: table.qr_token })).toBeNull();
  });

  it('gives the table a new QR, and the old sticker stops working', async () => {
    const venue = await makeVenue();
    const manager = await pairDevice(venue, 'MANAGER');
    const table = await save(venue);
    const rotated = await Mutation.rotateVenueTableQr({}, { id: table.id, deviceSession: manager.session }, guest());
    expect(rotated.qr_token).not.toBe(table.qr_token);
    expect(await Query.venueTableByQr({}, { qr_token: table.qr_token })).toBeNull();
    expect((await Query.venueTableByQr({}, { qr_token: rotated.qr_token }))!.table_label).toBe('T1');
  });
});

describe('the QR picture of a table', () => {
  const serveFood = (venue: SmartVenue, fields: Record<string, unknown> = {}) =>
    VenueModel.updateOne({ _id: venue.venueId }, { offers_food: true, ...fields });

  it('opens the venue menu with the table and its own QR token, as a PNG to show or print', async () => {
    const venue = await makeVenue();
    await serveFood(venue);
    const table = await save(venue, { label: 'Patio 2' });
    const qr = await Query.venueTableQrCode({}, { id: table.id }, venue.owner);
    const url = new URL(qr.url);
    expect(url.pathname).toBe(`/venue/${venue.venueId}`);
    expect(url.searchParams.get('selectedtab')).toBe('menu');
    expect(url.searchParams.get('table')).toBe('Patio 2');
    expect(url.searchParams.get('qr')).toBe(table.qr_token);
    expect(url.searchParams.get('dl')).toEqual(expect.any(String));
    expect(qr.qr_data_url).toMatch(/^data:image\/png;base64,/);
    // A manager tablet gets the same address; the link is minted for the owner of the venue.
    const manager = await pairDevice(venue, 'MANAGER');
    expect((await Query.venueTableQrCode({}, { id: table.id, deviceSession: manager.session }, guest())).url).toBe(qr.url);
    // Draws two real PNGs: about a second each here, several on a busy CI runner.
  }, 30_000);

  it('needs food turned on and a live venue, and is refused to a register', async () => {
    const venue = await makeVenue();
    const table = await save(venue);
    expect(await refusal(() => Query.venueTableQrCode({}, { id: table.id }, venue.owner))).toMatchObject({
      code: 'FAILED_PRECONDITION',
      message: 'Turn on food at this venue first',
    });
    await serveFood(venue, { is_active: false });
    expect(await refusal(() => Query.venueTableQrCode({}, { id: table.id }, venue.owner))).toMatchObject({
      code: 'FAILED_PRECONDITION',
      message: 'The menu opens once the venue is approved and live',
    });
    await serveFood(venue, { is_active: true });
    const register = await pairDevice(venue, 'REGISTER');
    expect((await refusal(() => Query.venueTableQrCode({}, { id: table.id, deviceSession: register.session }, guest()))).code).toBe('VENUE_DEVICE_FORBIDDEN');
  });

  it('answers FEATURE_DISABLED while Table QR is off', async () => {
    const venue = await makeVenue();
    await serveFood(venue);
    const table = await save(venue);
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.TABLE_QR]);
    expect((await refusal(() => Query.venueTableQrCode({}, { id: table.id }, venue.owner))).code).toBe('FEATURE_DISABLED');
  });
});

describe('the Tables flag', () => {
  it('answers FEATURE_DISABLED for every table call while Tables is off, and leaves staff tasks alone', async () => {
    const venue = await makeVenue();
    const table = await save(venue);
    await setVenueSmartFlags(false, [VENUE_SMART_FLAG.TABLES]);
    const byId = { id: table.id };
    for (const call of [
      () => Query.venueTables({}, { venue_id: venue.venueId }, venue.owner),
      () => Query.venueTable({}, byId, venue.owner),
      () => save(venue),
      () => Mutation.deleteVenueTable({}, byId, venue.owner),
      () => Mutation.setVenueTableStatus({}, { ...byId, status: 'IN_USE' }, venue.owner),
      () => Mutation.rotateVenueTableQr({}, byId, venue.owner),
    ]) {
      expect((await refusal(call)).code).toBe('FEATURE_DISABLED');
    }
    expect((await Query.venueStaffTasks({}, { venue_id: venue.venueId }, venue.owner)).tasks).toEqual([]);
    expect((await Query.venueTableByQr({}, { qr_token: table.qr_token }))!.venue_id).toBe(venue.venueId);
  });

  it('keeps a table id from another venue away from this owner', async () => {
    const venue = await makeVenue();
    const other = await makeVenue('Other cafe');
    const theirs = await save(other);
    expect((await refusal(() => Mutation.rotateVenueTableQr({}, { id: theirs.id }, venue.owner))).code).toBe('FORBIDDEN');
    expect((await refusal(() => Query.venueTable({}, { id: new Types.ObjectId().toHexString() }, venue.owner))).code).toBe('NOT_FOUND');
  });
});
