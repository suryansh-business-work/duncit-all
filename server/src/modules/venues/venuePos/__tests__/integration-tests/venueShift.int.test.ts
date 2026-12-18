/**
 * A register's shift against the in-memory database: opened by a cashier
 * with their PIN (or by the owner), retried safely, one open per register,
 * and closed with figures read from the bills themselves — never from the
 * register, which only sends the cash it counted.
 */
import { Types } from 'mongoose';
import { pairDevice, refusal, setVenueSmartFlags } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { VenuePosEventModel } from '../../venuePosEvent.model';
import { VenuePosOrderModel } from '../../venuePosOrder.model';
import { VenueShiftModel } from '../../venueShift.model';
import {
  CASHIER_PIN,
  MANAGER_PIN,
  Mutation,
  Query,
  addStaff,
  counter,
  exampleLines,
  initPosModels,
  makePosVenue,
  makeTill,
  op,
  payCash,
  ringUp,
  type PosVenue,
  type Till,
} from '../posTestKit';

beforeAll(initPosModels);
beforeEach(() => setVenueSmartFlags(true));
afterEach(() => jest.restoreAllMocks());

const open = (input: Record<string, unknown>, session?: string, ctx = counter()) =>
  Mutation.openVenueShift({}, { input: { client_op_id: op('open'), ...input }, deviceSession: session }, ctx);

const close = (shiftId: string, counted: number, session?: string, ctx = counter(), extra: Record<string, unknown> = {}) =>
  Mutation.closeVenueShift({}, { input: { shift_id: shiftId, counted_cash_paise: counted, ...extra }, deviceSession: session }, ctx);

const summary = (shiftId: string, session?: string, ctx = counter()) => Query.venueShift({}, { id: shiftId, deviceSession: session }, ctx);

let seq = 0;

/** A bill paid in full in a shift, as the till would have left it. */
async function seedPaid(venue: PosVenue, till: Till, method: 'UPI' | 'CASH' | 'CARD', amount: number, shiftId = till.shiftId) {
  seq += 1;
  const shift = new Types.ObjectId(shiftId);
  const register = new Types.ObjectId(till.registerId);
  const now = new Date();
  return VenuePosOrderModel.create({
    venue_id: new Types.ObjectId(venue.venueId),
    order_no: `#S${seq}`,
    client_op_id: `seed-${seq}-${new Types.ObjectId().toHexString()}`,
    type: 'TAKEAWAY',
    register_id: register,
    shift_id: shift,
    tax_mode: 'INCLUSIVE',
    gst_pct: 0,
    subtotal_paise: amount,
    taxable_paise: amount,
    total_paise: amount,
    status: 'PAID',
    paid_at: now,
    paid_shift_id: shift,
    payments: [{ method, amount_paise: amount, status: 'CONFIRMED', client_op_id: `pay-${seq}`, register_id: register, shift_id: shift, recorded_by: 'Counter phone', created_at: now, confirmed_at: now }],
  });
}

/** A second till on the same venue: its own REGISTER device bound to its own register, no shift yet. */
async function secondRegister(venue: PosVenue) {
  const device = await pairDevice(venue, 'REGISTER', 'Bar phone');
  const register = await Mutation.saveVenueRegister({}, { venue_id: venue.venueId, input: { name: 'Bar till', device_id: device.deviceId } }, venue.owner);
  return { session: device.session, registerId: register.id };
}

describe('opening a shift', () => {
  it('opens on the device with the cashier’s PIN, and reads its live figures', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const read = await summary(till.shiftId, till.session);
    expect(read).toMatchObject({
      id: till.shiftId,
      venue_id: venue.venueId,
      register_id: till.registerId,
      register_name: 'Counter 1',
      cashier_staff_id: till.cashierId,
      cashier_name: 'Ravi',
      status: 'OPEN',
      opening_cash_paise: 200000,
      opened_by: 'Counter phone',
      closed_at: null,
      totals: { upi_paise: 0, cash_paise: 0, card_paise: 0, total_paise: 0, cash_refunds_paise: 0, upi_refunds_paise: 0 },
      order_count: 0,
      pending_upi: 0,
      expected_cash_paise: 200000,
      counted_cash_paise: null,
      difference_paise: null,
    });
    expect(await VenuePosEventModel.findOne({ type: 'SHIFT_OPENED' }).lean()).toMatchObject({ data: { opening_cash_paise: 200000 } });
  });

  it('refuses a device without the cashier’s PIN, a chef’s PIN, another register’s device, and an unknown register', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const bar = await secondRegister(venue);
    expect(await refusal(() => open({ register_id: bar.registerId }, bar.session))).toMatchObject({ code: 'POS_APPROVAL_REQUIRED', message: 'The cashier opening this till enters their PIN' });
    const chef = await addStaff(venue, 'Kabir', 'CHEF', '5555');
    expect((await refusal(() => open({ register_id: bar.registerId, cashier: { staff_id: chef, pin: '5555' } }, bar.session))).code).toBe('POS_PIN_INVALID');
    expect((await refusal(() => open({ register_id: bar.registerId, cashier: { staff_id: till.cashierId, pin: CASHIER_PIN } }, till.session))).code).toBe('VENUE_DEVICE_FORBIDDEN');
    expect((await refusal(() => open({ register_id: new Types.ObjectId().toHexString() }, undefined, venue.owner))).code).toBe('NOT_FOUND');
    const opened = await open({ register_id: bar.registerId, cashier: { staff_id: till.managerId, pin: MANAGER_PIN } }, bar.session);
    expect(opened).toMatchObject({ cashier_name: 'Meera', opening_cash_paise: 0, status: 'OPEN' });
    expect(await refusal(() => open({ register_id: bar.registerId, opening_cash_paise: -1 }, undefined, venue.owner))).toMatchObject({ code: 'BAD_USER_INPUT', fields: { opening_cash_paise: 'Enter the opening cash' } });
  });

  it('lets the owner open without a cashier, answers a retry with the same shift, and starts the next float at the last count', async () => {
    const venue = await makePosVenue();
    const register = await Mutation.saveVenueRegister({}, { venue_id: venue.venueId, input: { name: 'Back till' } }, venue.owner);
    const opId = op('owner-open');
    const first = await open({ register_id: register.id, client_op_id: opId }, undefined, venue.owner);
    expect(first).toMatchObject({ cashier_staff_id: null, cashier_name: '', opening_cash_paise: 0, opened_by: 'Owner' });
    expect((await open({ register_id: register.id, client_op_id: opId }, undefined, venue.owner)).id).toBe(first.id);
    expect(await refusal(() => open({ register_id: register.id }, undefined, venue.owner))).toMatchObject({ code: 'POS_SHIFT_ALREADY_OPEN', message: 'A shift is already open on this register: close it first' });
    await close(first.id, 123400, undefined, venue.owner);
    const next = await open({ register_id: register.id }, undefined, venue.owner);
    expect(next).toMatchObject({ opening_cash_paise: 123400, status: 'OPEN' });
    expect(await VenueShiftModel.countDocuments({ register_id: new Types.ObjectId(register.id) })).toBe(2);
  });

  it('answers two opens of the same request landing together with the one shift', async () => {
    const venue = await makePosVenue();
    const register = await Mutation.saveVenueRegister({}, { venue_id: venue.venueId, input: { name: 'Back till' } }, venue.owner);
    const opId = op('race');
    const first = await open({ register_id: register.id, client_op_id: opId, opening_cash_paise: 5000 }, undefined, venue.owner);
    // The second request read "no shift yet" just before the first one wrote it.
    jest.spyOn(VenueShiftModel, 'findOne').mockResolvedValueOnce(null);
    const second = await open({ register_id: register.id, client_op_id: opId, opening_cash_paise: 5000 }, undefined, venue.owner);
    expect(second.id).toBe(first.id);
    expect(await VenueShiftModel.countDocuments({ register_id: new Types.ObjectId(register.id) })).toBe(1);
  });

  it('passes on an unexpected write failure as it is', async () => {
    const venue = await makePosVenue();
    const register = await Mutation.saveVenueRegister({}, { venue_id: venue.venueId, input: { name: 'Back till' } }, venue.owner);
    jest.spyOn(VenueShiftModel, 'create').mockRejectedValueOnce(new Error('primary stepped down'));
    expect((await refusal(() => open({ register_id: register.id, opening_cash_paise: 0 }, undefined, venue.owner))).message).toBe('primary stepped down');
  });
});

describe('closing a shift', () => {
  it('closes the worked example from the bills: 33 orders, ₹12,980, expected cash ₹5,200, ₹10 short', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    // 32 earlier bills, ₹12,480: UPI ₹7,280 over 14, cash ₹3,000 over 13, card ₹2,200 over 5.
    for (let index = 0; index < 14; index += 1) await seedPaid(venue, till, 'UPI', 52000);
    for (let index = 0; index < 12; index += 1) await seedPaid(venue, till, 'CASH', 23000);
    await seedPaid(venue, till, 'CASH', 24000);
    for (let index = 0; index < 4; index += 1) await seedPaid(venue, till, 'CARD', 44000);
    const cardBill = await ringUp(venue, till, [{ dish_id: venue.dishes.croissant, qty: 2 }, { dish_id: venue.dishes.coldBrew, size: 'Regular', qty: 1 }]);
    const card = await Mutation.recordVenuePosCardPayment({}, { input: { order_id: cardBill.id, client_op_id: op('card'), amount_paise: 44000, card_reference: 'SLIP 0042' }, deviceSession: till.session }, counter());
    expect(card.order.status).toBe('PAID');
    // The ₹500 bill: ₹560 less ₹60, UPI ₹300 (confirmed by its QR) and ₹200 cash from ₹300 tendered.
    const bill = await ringUp(venue, till, exampleLines(venue));
    await Mutation.applyVenuePosDiscount({}, { input: { order_id: bill.id, client_op_id: op('disc'), kind: 'AMOUNT', value: 6000, reason: 'Regular guest' } }, venue.owner);
    const now = new Date();
    await VenuePosOrderModel.updateOne(
      { _id: new Types.ObjectId(bill.id) },
      { $push: { payments: { method: 'UPI', amount_paise: 30000, status: 'CONFIRMED', client_op_id: 'qr-300', register_id: new Types.ObjectId(till.registerId), shift_id: new Types.ObjectId(till.shiftId), recorded_by: 'Counter phone', created_at: now, confirmed_at: now } }, $inc: { version: 1 } }
    );
    const cash = await payCash(till, bill.id, 20000, 30000);
    expect(cash.payment).toMatchObject({ amount_paise: 20000, tendered_paise: 30000, change_paise: 10000 });
    expect(cash.order).toMatchObject({ status: 'PAID', total_paise: 50000, due_paise: 0 });
    // Another register's shift and an unpaid bill count for nothing here.
    const other = await makeTill(await makePosVenue());
    await seedPaid(venue, other, 'CASH', 99900, other.shiftId);
    await ringUp(venue, till);

    const live = await summary(till.shiftId, till.session);
    expect(live).toMatchObject({ order_count: 33, expected_cash_paise: 520000, totals: { upi_paise: 758000, cash_paise: 320000, card_paise: 220000, total_paise: 1298000 } });
    const closed = await close(till.shiftId, 519000, till.session);
    expect(closed).toMatchObject({
      status: 'CLOSED',
      closed_by: 'Counter phone',
      order_count: 33,
      totals: { upi_paise: 758000, cash_paise: 320000, card_paise: 220000, total_paise: 1298000, cash_refunds_paise: 0, upi_refunds_paise: 0 },
      expected_cash_paise: 520000,
      counted_cash_paise: 519000,
      difference_paise: -1000,
      pending_upi: 0,
      unsynced_offline_at_close: 0,
      close_note: '',
    });
    expect(closed.closed_at).toEqual(expect.any(String));
    expect(await VenuePosEventModel.findOne({ type: 'SHIFT_CLOSED' }).lean()).toMatchObject({ data: { counted_cash_paise: 519000, expected_cash_paise: 520000, difference_paise: -1000, total_paise: 1298000 } });
    // Money that lands after the close is not rewritten into the count.
    await seedPaid(venue, till, 'CASH', 1000);
    expect(await summary(till.shiftId, till.session)).toMatchObject({ order_count: 33, expected_cash_paise: 520000, counted_cash_paise: 519000 });
  });

  it('takes processed cash refunds out of the drawer, notes UPI refunds and waiting UPI, and keeps the register’s warning', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await seedPaid(venue, till, 'CASH', 50000);
    const shift = new Types.ObjectId(till.shiftId);
    const refund = (method: string, amount: number, status: string) => ({
      amount_paise: amount,
      reason: 'Cold coffee',
      method,
      status,
      client_op_id: op('refund'),
      requested_by: 'Counter phone',
      requested_at: new Date(),
      shift_id: shift,
    });
    await VenuePosOrderModel.updateOne(
      { _id: order._id },
      { $push: { refunds: { $each: [refund('CASH_DRAWER', 10000, 'PROCESSED'), refund('CASH_DRAWER', 5000, 'PENDING'), refund('ORIGINAL_UPI', 3000, 'PROCESSED')] } } }
    );
    const waiting = await ringUp(venue, till);
    await VenuePosOrderModel.updateOne(
      { _id: new Types.ObjectId(waiting.id) },
      { $push: { payments: { method: 'UPI', amount_paise: 7000, status: 'PENDING', client_op_id: 'qr-wait', register_id: new Types.ObjectId(till.registerId), shift_id: shift, recorded_by: 'Counter phone', created_at: new Date() } } }
    );
    const closed = await close(till.shiftId, 240000, till.session, counter(), { unsynced_offline_count: 2, note: ' Count checked twice ' });
    expect(closed).toMatchObject({
      totals: { cash_paise: 50000, total_paise: 50000, cash_refunds_paise: 10000, upi_refunds_paise: 3000 },
      expected_cash_paise: 240000,
      difference_paise: 0,
      pending_upi: 1,
      unsynced_offline_at_close: 2,
      close_note: 'Count checked twice',
      order_count: 1,
    });
  });

  it('answers a second close with the shift as it was closed', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const first = await close(till.shiftId, 200000, till.session);
    const again = await close(till.shiftId, 1, till.session);
    expect(again).toEqual(first);
    expect(await VenuePosEventModel.countDocuments({ type: 'SHIFT_CLOSED' })).toBe(1);
  });

  it('answers a close that lost a race with what the winner stored', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    jest.spyOn(VenueShiftModel, 'findOneAndUpdate').mockImplementationOnce((async () => {
      await VenueShiftModel.updateOne({ _id: new Types.ObjectId(till.shiftId) }, { $set: { status: 'CLOSED', counted_cash_paise: 150000, closed_by: 'Manager phone' } });
      return null;
    }) as unknown as typeof VenueShiftModel.findOneAndUpdate);
    const lost = await close(till.shiftId, 200000, till.session);
    expect(lost).toMatchObject({ status: 'CLOSED', counted_cash_paise: 150000, closed_by: 'Manager phone' });
    expect(await VenuePosEventModel.countDocuments({ type: 'SHIFT_CLOSED' })).toBe(0);
  });

  it('answers with the shift as read when it vanished under the close', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    jest.spyOn(VenueShiftModel, 'findOneAndUpdate').mockImplementationOnce((async () => {
      await VenueShiftModel.deleteOne({ _id: new Types.ObjectId(till.shiftId) });
      return null;
    }) as unknown as typeof VenueShiftModel.findOneAndUpdate);
    expect(await close(till.shiftId, 200000, till.session)).toMatchObject({ id: till.shiftId, status: 'OPEN', counted_cash_paise: null });
  });

  it('refuses another register’s device, a kitchen screen, an unknown shift and a negative count', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const bar = await secondRegister(venue);
    expect((await refusal(() => close(till.shiftId, 1000, bar.session))).code).toBe('VENUE_DEVICE_FORBIDDEN');
    const kitchen = await pairDevice(venue, 'KITCHEN');
    expect((await refusal(() => close(till.shiftId, 1000, kitchen.session))).code).toBe('VENUE_DEVICE_FORBIDDEN');
    expect(await refusal(() => close(new Types.ObjectId().toHexString(), 1000, undefined, venue.owner))).toMatchObject({ code: 'NOT_FOUND', message: 'Shift not found' });
    expect(await refusal(() => close(till.shiftId, -5, till.session))).toMatchObject({ code: 'BAD_USER_INPUT', fields: { counted_cash_paise: 'Enter the cash counted in the drawer' } });
    expect((await summary(till.shiftId, till.session)).status).toBe('OPEN');
  });
});

describe('listing shifts', () => {
  it('lists the venue’s shifts newest first for the owner, and only its own till’s for a register', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    await close(till.shiftId, 200000, till.session);
    const second = await open({ register_id: till.registerId, cashier: { staff_id: till.cashierId, pin: CASHIER_PIN } }, till.session);
    const bar = await secondRegister(venue);
    const barShift = await open({ register_id: bar.registerId, cashier: { staff_id: till.cashierId, pin: CASHIER_PIN } }, bar.session);
    // A shift whose register and cashier records are gone still lists, without their names.
    await VenueShiftModel.create({
      venue_id: new Types.ObjectId(venue.venueId),
      register_id: new Types.ObjectId(),
      cashier_staff_id: new Types.ObjectId(),
      status: 'CLOSED',
      opening_cash_paise: 0,
      opened_at: new Date(Date.now() - 86_400_000),
      open_op_id: 'legacy-open',
    });
    const list = (args: Record<string, unknown>, session?: string, ctx = counter()) => Query.venueShifts({}, { venue_id: venue.venueId, deviceSession: session, ...args }, ctx);
    const all = await list({}, undefined, venue.owner);
    expect(all.map((each) => [each.id, each.register_name, each.cashier_name])).toEqual([
      [barShift.id, 'Bar till', 'Ravi'],
      [second.id, 'Counter 1', 'Ravi'],
      [till.shiftId, 'Counter 1', 'Ravi'],
      [expect.any(String), '', ''],
    ]);
    expect((await list({ limit: 1 }, undefined, venue.owner)).map((each) => each.id)).toEqual([barShift.id]);
    expect(await refusal(() => list({}, till.session))).toMatchObject({ code: 'BAD_USER_INPUT', fields: { register_id: 'Choose this register' } });
    expect((await list({ register_id: till.registerId }, till.session)).map((each) => each.id)).toEqual([second.id, till.shiftId]);
    expect((await refusal(() => list({ register_id: bar.registerId }, till.session))).code).toBe('VENUE_DEVICE_FORBIDDEN');
    const manager = await pairDevice(venue, 'MANAGER');
    expect(await list({}, manager.session)).toHaveLength(4);
  });
});
