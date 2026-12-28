/**
 * Ringing bills up and working them, against the in-memory database: the
 * server prices every line from the venue's own menu, a retried create or
 * change applies once, sent lines are only voided (with a manager's PIN on a
 * register), and hold, resume, table moves, voids, discounts and merges each
 * land in one guarded write.
 */
import { Types } from 'mongoose';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { pairDevice, refusal, setVenueSmartFlags } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { VenueFoodCouponModel } from '@modules/venues/venueFood/venueFoodCoupon.model';
import { VenueTableModel } from '@modules/venues/venueTable/venueTable.model';
import { makeContext } from '@test/harness';
import { VenueKotModel } from '../../venueKot.model';
import { VenuePosEventModel } from '../../venuePosEvent.model';
import { VenuePosOrderModel } from '../../venuePosOrder.model';
import {
  Mutation,
  Query,
  counter,
  exampleLines,
  initPosModels,
  makePosVenue,
  makeTill,
  managerApproval,
  op,
  payCash,
  ringUp,
  type PosVenue,
  type Till,
} from '../posTestKit';

beforeAll(initPosModels);
beforeEach(() => setVenueSmartFlags(true));
afterEach(() => jest.restoreAllMocks());

const update = (till: Till, orderId: string, input: Record<string, unknown>) =>
  Mutation.updateVenuePosOrderLines({}, { input: { order_id: orderId, client_op_id: op('lines'), ...input }, deviceSession: till.session }, counter());

const step = (name: 'holdVenuePosOrder' | 'resumeVenuePosOrder', till: Till, orderId: string, opId = op(name)) =>
  Mutation[name]({}, { input: { order_id: orderId, client_op_id: opId }, deviceSession: till.session }, counter());

const send = (till: Till, orderId: string) => Mutation.sendVenuePosKot({}, { input: { order_id: orderId, client_op_id: op('kot') }, deviceSession: till.session }, counter());

async function makeTable(venue: PosVenue, label = 'T4') {
  const table = await VenueTableModel.create({ venue_id: new Types.ObjectId(venue.venueId), label, label_key: label.toLowerCase(), seats: 4, qr_token: new Types.ObjectId().toHexString() });
  return table._id.toHexString();
}

describe('ringing a bill up', () => {
  it('prices the worked example from the menu: 2 × (₹180 + ₹30 oat) + ₹140 = ₹560, numbered #001', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    expect(order).toMatchObject({ order_no: '#001', source: 'REGISTER', type: 'TAKEAWAY', status: 'OPEN', subtotal_paise: 56000, total_paise: 56000, due_paise: 56000, shift_id: till.shiftId });
    expect(order.lines.map((line) => [line.name, line.station, line.unit_paise, line.qty, line.line_paise, line.sent])).toEqual([
      ['Cappuccino', 'BAR', 21000, 2, 42000, false],
      ['Croissant', 'KITCHEN', 14000, 1, 14000, false],
    ]);
    expect(order.lines[0].modifiers).toEqual([{ group: 'Milk', name: 'Oat', price_paise: 3000 }]);
    expect((await ringUp(venue, till, [])).order_no).toBe('#002');
    expect(await VenuePosEventModel.countDocuments({ type: 'ORDER_CREATED', venue_id: new Types.ObjectId(venue.venueId) })).toBe(2);
  });

  it('adds GST on top for an EXCLUSIVE venue and keeps it inside for an INCLUSIVE one', async () => {
    const exclusive = await makePosVenue({ taxMode: 'EXCLUSIVE', gstPct: 5 });
    const bill = await ringUp(exclusive, await makeTill(exclusive));
    expect(bill).toMatchObject({ tax_mode: 'EXCLUSIVE', gst_pct: 5, taxable_paise: 56000, tax_paise: 2800, total_paise: 58800 });
    const inclusive = await makePosVenue({ taxMode: 'INCLUSIVE', gstPct: 5 });
    expect(await ringUp(inclusive, await makeTill(inclusive))).toMatchObject({ taxable_paise: 53333, tax_paise: 2667, total_paise: 56000 });
  });

  it('adds no GST to a bill at a venue with no GSTIN, even when a rate is set', async () => {
    const venue = await makePosVenue({ taxMode: 'EXCLUSIVE', gstPct: 5, gstin: '' });
    expect(await ringUp(venue, await makeTill(venue))).toMatchObject({ gst_pct: 0, tax_paise: 0, total_paise: 56000 });
  });

  it('answers a retried create, or two taps landing together, with the one bill', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const input = { venue_id: venue.venueId, register_id: till.registerId, client_op_id: op('dup'), type: 'DINE_IN', lines: exampleLines(venue) };
    const [first, second] = await Promise.all([
      Mutation.createVenuePosOrder({}, { input, deviceSession: till.session }, counter()),
      Mutation.createVenuePosOrder({}, { input, deviceSession: till.session }, counter()),
    ]);
    expect(second.id).toBe(first.id);
    const again = await Mutation.createVenuePosOrder({}, { input, deviceSession: till.session }, counter());
    expect(again.id).toBe(first.id);
    expect(await VenuePosOrderModel.countDocuments({ venue_id: new Types.ObjectId(venue.venueId) })).toBe(1);
  });

  it('takes the table, its guests and a note; refuses a table of another venue', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const tableId = await makeTable(venue);
    const order = await ringUp(venue, till, [], { type: 'DINE_IN', table_id: tableId, guests: 3, note: ' window seat ' });
    expect(order).toMatchObject({ table_id: tableId, table_label: 'T4', guests: 3, note: 'window seat', type: 'DINE_IN' });
    const other = await makePosVenue();
    const otherTable = await makeTable(other, 'T9');
    expect(await refusal(() => ringUp(venue, till, [], { table_id: otherTable }))).toMatchObject({ code: 'BAD_USER_INPUT', fields: { table_id: 'Choose a table of this venue' } });
  });

  it('refuses a bill on a register with no open shift, and a REGISTER device on a register it does not run', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const spare = await Mutation.saveVenueRegister({}, { venue_id: venue.venueId, input: { name: 'Bar till' } }, venue.owner);
    const owned = { venue_id: venue.venueId, register_id: spare.id, client_op_id: op(), type: 'TAKEAWAY' };
    expect(await refusal(() => Mutation.createVenuePosOrder({}, { input: owned }, venue.owner))).toMatchObject({ code: 'POS_SHIFT_REQUIRED' });
    expect(await refusal(() => Mutation.createVenuePosOrder({}, { input: owned, deviceSession: till.session }, counter()))).toMatchObject({
      code: 'VENUE_DEVICE_FORBIDDEN',
      message: 'This device is not this register',
    });
    expect(await refusal(() => Mutation.createVenuePosOrder({}, { input: { ...owned, register_id: new Types.ObjectId().toHexString() } }, venue.owner))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('lets no KITCHEN or CAMERA device, nor another owner, ring a bill up', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const input = { venue_id: venue.venueId, register_id: till.registerId, client_op_id: op(), type: 'TAKEAWAY' };
    for (const role of ['KITCHEN', 'CAMERA', 'PROCESSOR'] as const) {
      const device = await pairDevice(venue, role);
      expect((await refusal(() => Mutation.createVenuePosOrder({}, { input, deviceSession: device.session }, counter()))).code).toBe('VENUE_DEVICE_FORBIDDEN');
    }
    const stranger = makeContext({ id: new Types.ObjectId().toHexString(), roles: ['USER'] });
    expect((await refusal(() => Mutation.createVenuePosOrder({}, { input }, stranger))).code).toBeDefined();
    expect(await VenuePosOrderModel.countDocuments({})).toBe(0);
  });

  it('refuses what is not on the menu, sold out, switched off, or picked wrongly', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const ring = (line: Record<string, unknown>) => refusal(() => ringUp(venue, till, [{ qty: 1, ...line }]));
    expect(await ring({ dish_id: new Types.ObjectId().toHexString() })).toMatchObject({ code: 'BAD_USER_INPUT', fields: { 'lines.0.dish_id': 'That dish is no longer on the menu' } });
    expect(await ring({ dish_id: venue.dishes.brownie })).toMatchObject({ code: 'POS_DISH_UNAVAILABLE', message: 'Brownie is not available right now' });
    expect((await ring({ dish_id: venue.dishes.chai })).code).toBe('POS_DISH_UNAVAILABLE');
    expect(await ring({ dish_id: venue.dishes.coldBrew })).toMatchObject({ fields: { 'lines.0.size': 'Choose a size of Cold Brew' } });
    expect(await ring({ dish_id: venue.dishes.coldBrew, size: 'Huge' })).toMatchObject({ fields: { 'lines.0.size': 'Choose a size of Cold Brew' } });
    expect(await ring({ dish_id: venue.dishes.croissant, size: 'Large' })).toMatchObject({ fields: { 'lines.0.size': 'Croissant comes in one size' } });
    expect((await ring({ dish_id: venue.dishes.croissant, modifiers: [{ group: 'Milk', option: 'Oat' }] })).message).toBe('Croissant has no Milk choice');
    expect((await ring({ dish_id: venue.dishes.cappuccino, modifiers: [{ group: 'milk', option: 'Oat' }, { group: 'Milk', option: 'Almond' }] })).message).toBe('Choose one Milk for Cappuccino');
    expect((await ring({ dish_id: venue.dishes.cappuccino, modifiers: [{ group: 'Milk', option: 'Soy' }] })).message).toBe('Soy is not a Milk choice for Cappuccino');
    expect(await ring({ dish_id: venue.dishes.cappuccino, qty: 0 })).toMatchObject({ code: 'BAD_USER_INPUT', message: 'Choose at least 1' });
  });

  it('prices a size by its own price and enforces a required, pick-many modifier group', async () => {
    const venue = await makePosVenue();
    await VenueModel.updateOne(
      { _id: new Types.ObjectId(venue.venueId), 'food_menu._id': new Types.ObjectId(venue.dishes.cappuccino) },
      { $set: { 'food_menu.$.modifier_groups': [{ name: 'Extras', required: true, choose: 'MANY', options: [{ name: 'Shot', price: 40 }, { name: 'Syrup', price: 25 }] }] } }
    );
    const till = await makeTill(venue);
    expect((await refusal(() => ringUp(venue, till, [{ dish_id: venue.dishes.cappuccino, qty: 1 }]))).message).toBe('Choose Extras for Cappuccino');
    expect((await refusal(() => ringUp(venue, till, [{ dish_id: venue.dishes.cappuccino, qty: 1, modifiers: [{ group: 'Extras', option: 'Shot' }, { group: 'Extras', option: 'shot' }] }]))).message).toBe('Extras was picked twice');
    const order = await ringUp(venue, till, [
      { dish_id: venue.dishes.cappuccino, qty: 1, modifiers: [{ group: 'Extras', option: 'Shot' }, { group: 'Extras', option: 'Syrup' }] },
      { dish_id: venue.dishes.coldBrew, qty: 2, size: 'large' },
    ]);
    expect(order.lines.map((line) => [line.size, line.unit_paise, line.line_paise])).toEqual([
      [null, 24500, 24500],
      ['Large', 20000, 40000],
    ]);
  });
});

describe('changing the lines', () => {
  it('replaces the unsent lines, keeping an edited line’s id, and refuses a stale version', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    const coffee = order.lines[0];
    const changed = await update(till, order.id, { expected_version: order.version, lines: [{ line_id: coffee.id, dish_id: venue.dishes.cappuccino, qty: 3, note: 'extra hot' }], guests: 2, note: 'regulars' });
    expect(changed).toMatchObject({ total_paise: 54000, guests: 2, note: 'regulars' });
    expect(changed.lines).toHaveLength(1);
    expect(changed.lines[0]).toMatchObject({ id: coffee.id, qty: 3, note: 'extra hot', unit_paise: 18000 });
    expect(await refusal(() => update(till, order.id, { expected_version: order.version, lines: [] }))).toMatchObject({ code: 'POS_CONFLICT' });
  });

  it('applies a retried change once', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till, []);
    const input = { order_id: order.id, client_op_id: op('same'), lines: [{ dish_id: venue.dishes.croissant, qty: 1 }] };
    const first = await Mutation.updateVenuePosOrderLines({}, { input, deviceSession: till.session }, counter());
    const again = await Mutation.updateVenuePosOrderLines({}, { input: { ...input, lines: [] }, deviceSession: till.session }, counter());
    expect(again.version).toBe(first.version);
    expect(again.lines).toHaveLength(1);
  });

  it('only voids a sent line, and only with a manager’s PIN on a register that asks for one', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    const sent = (await send(till, order.id)).order;
    const coffee = sent.lines[0].id;
    expect(await refusal(() => update(till, order.id, { lines: [{ line_id: coffee, dish_id: venue.dishes.cappuccino, qty: 1 }] }))).toMatchObject({
      fields: { 'lines.0.line_id': 'That item was already sent to the kitchen: void it instead' },
    });
    expect((await refusal(() => update(till, order.id, { lines: [], void_line_ids: [coffee] }))).code).toBe('POS_APPROVAL_REQUIRED');
    expect((await refusal(() => update(till, order.id, { lines: [], void_line_ids: [coffee], approval: managerApproval(till, '0000') }))).code).toBe('POS_PIN_INVALID');
    expect((await refusal(() => update(till, order.id, { lines: [], void_line_ids: [coffee], approval: { staff_id: till.cashierId, pin: '1234' } }))).code).toBe('POS_PIN_INVALID');
    const voided = await update(till, order.id, { lines: [], void_line_ids: [coffee], approval: managerApproval(till) });
    expect(voided.lines.map((line) => [line.name, line.voided])).toEqual([
      ['Cappuccino', true],
      ['Croissant', false],
    ]);
    expect(voided.total_paise).toBe(14000);
    expect(await VenuePosEventModel.findOne({ type: 'LINE_VOIDED' }).lean()).toMatchObject({ actor: { kind: 'DEVICE', approved_by_staff_id: till.managerId }, data: { line_id: coffee, approved_by: 'Meera (manager)' } });
    expect((await refusal(() => update(till, order.id, { lines: [], void_line_ids: [coffee], approval: managerApproval(till) }))).fields).toEqual({ void_line_ids: 'Only an item already sent to the kitchen is voided' });
  });

  it('needs no PIN on a register with manager approval off, nor from the owner', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue, { managerApproval: false });
    const order = await send(till, (await ringUp(venue, till)).id);
    const voided = await update(till, order.order.id, { lines: [], void_line_ids: [order.order.lines[1].id] });
    expect(voided.lines[1].voided).toBe(true);
    const owned = await Mutation.updateVenuePosOrderLines({}, { input: { order_id: order.order.id, client_op_id: op(), lines: [], void_line_ids: [order.order.lines[0].id] } }, venue.owner);
    expect(owned.total_paise).toBe(0);
  });

  it('refuses a change that would take the bill below what was paid, and any change once paid', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    await payCash(till, order.id, 20000);
    expect((await refusal(() => update(till, order.id, { lines: [{ dish_id: venue.dishes.croissant, qty: 1 }] }))).code).toBe('POS_OVERPAYMENT');
    await payCash(till, order.id, 36000);
    expect(await refusal(() => update(till, order.id, { lines: [] }))).toMatchObject({ code: 'POS_ORDER_CLOSED', message: 'Bill #001 is paid and can no longer change' });
  });
});

describe('hold, resume, table and void', () => {
  it('holds and resumes the same bill, each step once', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    const held = await step('holdVenuePosOrder', till, order.id);
    expect(held).toMatchObject({ id: order.id, status: 'HELD', held_by: 'Counter phone' });
    expect((await step('holdVenuePosOrder', till, order.id)).status).toBe('HELD');
    const resumed = await step('resumeVenuePosOrder', till, order.id);
    expect(resumed).toMatchObject({ id: order.id, order_no: order.order_no, status: 'OPEN', held_at: null, lines: order.lines });
    expect((await step('resumeVenuePosOrder', till, order.id)).status).toBe('OPEN');
  });

  it('moves a bill to a table and off it again; the bill never closes because of its table', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const tableId = await makeTable(venue);
    const order = await ringUp(venue, till);
    const moved = await Mutation.moveVenuePosOrderTable({}, { input: { order_id: order.id, client_op_id: op(), table_id: tableId }, deviceSession: till.session }, counter());
    expect(moved).toMatchObject({ table_id: tableId, table_label: 'T4', status: 'OPEN' });
    await VenueTableModel.updateOne({ _id: new Types.ObjectId(tableId) }, { $set: { status: 'AVAILABLE' } });
    const cleared = await Mutation.moveVenuePosOrderTable({}, { input: { order_id: order.id, client_op_id: op(), table_id: null }, deviceSession: till.session }, counter());
    expect(cleared).toMatchObject({ table_id: null, table_label: null, status: 'OPEN' });
  });

  it('voids an unpaid bill with approval and refuses one money was taken on', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    const input = { order_id: order.id, client_op_id: op('void'), reason: 'Customer left' };
    expect((await refusal(() => Mutation.voidVenuePosOrder({}, { input, deviceSession: till.session }, counter()))).code).toBe('POS_APPROVAL_REQUIRED');
    const voided = await Mutation.voidVenuePosOrder({}, { input: { ...input, approval: managerApproval(till) }, deviceSession: till.session }, counter());
    expect(voided).toMatchObject({ status: 'VOID', void_reason: 'Customer left' });
    expect((await Mutation.voidVenuePosOrder({}, { input: { ...input, approval: managerApproval(till) }, deviceSession: till.session }, counter())).version).toBe(voided.version);
    expect(await VenuePosEventModel.countDocuments({ type: 'ORDER_VOIDED' })).toBe(1);
    const paid = await ringUp(venue, till);
    await payCash(till, paid.id, 100);
    const refused = await refusal(() => Mutation.voidVenuePosOrder({}, { input: { order_id: paid.id, client_op_id: op(), reason: 'oops', approval: managerApproval(till) }, deviceSession: till.session }, counter()));
    expect(refused).toMatchObject({ code: 'POS_ORDER_CLOSED', message: 'Money was taken on this bill: refund it instead of voiding' });
  });
});

describe('discounts', () => {
  const discount = (till: Till, orderId: string, input: Record<string, unknown>, session: string | null = till.session) =>
    Mutation.applyVenuePosDiscount({}, { input: { order_id: orderId, client_op_id: op('disc'), reason: 'Regular guest', ...input }, deviceSession: session }, counter());

  it('takes ₹60 off the worked example with a manager’s PIN: ₹560 → ₹500, audited', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    expect((await refusal(() => discount(till, order.id, { kind: 'AMOUNT', value: 6000 }))).code).toBe('POS_APPROVAL_REQUIRED');
    const done = await discount(till, order.id, { kind: 'AMOUNT', value: 6000, approval: managerApproval(till) });
    expect(done).toMatchObject({ subtotal_paise: 56000, discount_paise: 6000, total_paise: 50000, discount: { kind: 'AMOUNT', value: 6000, amount_paise: 6000, reason: 'Regular guest', approved_by_staff_id: till.managerId } });
    expect(await VenuePosEventModel.findOne({ type: 'DISCOUNT_APPLIED' }).lean()).toMatchObject({ data: { kind: 'AMOUNT', amount_paise: 6000, approved_by: 'Meera (manager)' } });
  });

  it('applies a percent from the manager’s own phone without a PIN, capped at the bill', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const manager = await pairDevice(venue, 'MANAGER');
    const order = await ringUp(venue, till);
    expect((await discount(till, order.id, { kind: 'PERCENT', value: 12.5 }, manager.session)).discount_paise).toBe(7000);
    expect((await discount(till, order.id, { kind: 'AMOUNT', value: 99999999 }, manager.session)).total_paise).toBe(0);
  });

  it('refuses a discount that is not a whole amount, over 100%, missing, or below what was paid', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue, { managerApproval: false });
    const order = await ringUp(venue, till);
    expect((await refusal(() => discount(till, order.id, { kind: 'AMOUNT', value: 10.5 }))).fields).toEqual({ value: 'Enter the amount in whole paise' });
    expect((await refusal(() => discount(till, order.id, { kind: 'PERCENT', value: 101 }))).fields).toEqual({ value: 'Enter a percent from 0 to 100' });
    expect((await refusal(() => discount(till, order.id, { kind: 'PERCENT' }))).fields).toEqual({ value: 'Enter the discount' });
    await payCash(till, order.id, 55000);
    expect((await refusal(() => discount(till, order.id, { kind: 'AMOUNT', value: 6000 }))).code).toBe('POS_OVERPAYMENT');
  });

  it('takes a venue coupon without a use limit, and refuses the rest', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue, { managerApproval: false });
    const venueId = new Types.ObjectId(venue.venueId);
    await VenueFoodCouponModel.create([
      { venue_id: venueId, code: 'WELCOME10', discount_pct: 10, is_active: true },
      { venue_id: venueId, code: 'LIMITED', discount_pct: 10, is_active: true, max_uses: 5 },
      { venue_id: venueId, code: 'BIGBILL', discount_pct: 10, is_active: true, min_order_paise: 100000 },
      { venue_id: venueId, code: 'OLD', discount_pct: 10, is_active: true, valid_until: new Date(Date.now() - 60_000) },
    ]);
    const order = await ringUp(venue, till);
    expect((await refusal(() => discount(till, order.id, { kind: 'COUPON' }))).fields).toEqual({ coupon_code: 'Enter the coupon code' });
    expect((await refusal(() => discount(till, order.id, { kind: 'COUPON', coupon_code: 'old' }))).fields).toEqual({ coupon_code: 'That coupon is not valid right now' });
    expect((await refusal(() => discount(till, order.id, { kind: 'COUPON', coupon_code: 'nope' }))).fields).toEqual({ coupon_code: 'That coupon is not valid right now' });
    expect((await refusal(() => discount(till, order.id, { kind: 'COUPON', coupon_code: 'limited' }))).fields).toEqual({ coupon_code: 'This coupon has a use limit: it works on QR orders only' });
    expect((await refusal(() => discount(till, order.id, { kind: 'COUPON', coupon_code: 'bigbill' }))).fields).toEqual({ coupon_code: 'The bill is below this coupon’s minimum' });
    const done = await discount(till, order.id, { kind: 'COUPON', coupon_code: 'welcome10' });
    expect(done).toMatchObject({ discount_paise: 5600, total_paise: 50400, discount: { kind: 'COUPON', value: 10, coupon_code: 'WELCOME10' } });
  });

  it('answers a retried discount with the bill as it is, and refuses one on a closed bill', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue, { managerApproval: false });
    const order = await ringUp(venue, till);
    const input = { order_id: order.id, client_op_id: op('d'), kind: 'AMOUNT', value: 1000, reason: 'Late order' };
    const first = await Mutation.applyVenuePosDiscount({}, { input, deviceSession: till.session }, counter());
    const again = await Mutation.applyVenuePosDiscount({}, { input: { ...input, value: 5000 }, deviceSession: till.session }, counter());
    expect(again).toMatchObject({ version: first.version, discount_paise: 1000 });
    await payCash(till, order.id, 55000);
    expect((await refusal(() => discount(till, order.id, { kind: 'AMOUNT', value: 100 }))).code).toBe('POS_ORDER_CLOSED');
  });
});

describe('merging two bills', () => {
  const merge = (till: Till, target: string, source: string, opId = op('merge')) =>
    Mutation.mergeVenuePosOrders({}, { input: { target_order_id: target, source_order_id: source, client_op_id: opId }, deviceSession: till.session }, counter());

  it('moves the source’s lines and tickets onto the target and voids the source as merged', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const target = await ringUp(venue, till, [{ dish_id: venue.dishes.croissant, qty: 1 }]);
    const source = (await send(till, (await ringUp(venue, till, [{ dish_id: venue.dishes.cappuccino, qty: 2 }])).id)).order;
    const opId = op('merge');
    const merged = await merge(till, target.id, source.id, opId);
    expect(merged).toMatchObject({ id: target.id, total_paise: 50000, note: null });
    expect(merged.lines.map((line) => [line.name, line.sent])).toEqual([
      ['Croissant', false],
      ['Cappuccino', true],
    ]);
    expect(await VenuePosOrderModel.findById(source.id).lean()).toMatchObject({ status: 'VOID', merged_into: new Types.ObjectId(target.id), void_reason: 'Merged into #001' });
    expect(await VenueKotModel.findOne({ order_id: new Types.ObjectId(target.id) }).lean()).toMatchObject({ order_no: '#001' });
    expect((await merge(till, target.id, source.id, opId)).version).toBe(merged.version);
    expect(await VenuePosEventModel.countDocuments({ type: 'ORDER_MERGED' })).toBe(1);
  });

  it('keeps the kitchen notes of both bills, the same one once', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const target = await ringUp(venue, till, undefined, { note: 'Nut allergy' });
    const same = await ringUp(venue, till, undefined, { note: 'Nut allergy' });
    expect((await merge(till, target.id, same.id)).note).toBe('Nut allergy');
    const other = await ringUp(venue, till, undefined, { note: 'Serve together' });
    expect((await merge(till, target.id, other.id)).note).toBe('Nut allergy · Serve together');
  });

  it('refuses the same bill twice, a bill of another venue, and a source money was taken on', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const target = await ringUp(venue, till);
    expect((await refusal(() => merge(till, target.id, target.id))).fields).toEqual({ source_order_id: 'Choose two different bills' });
    const other = await makePosVenue();
    const otherBill = await ringUp(other, await makeTill(other));
    expect((await refusal(() => merge(till, target.id, otherBill.id))).fields).toEqual({ source_order_id: 'Both bills must be of this venue' });
    const paid = await ringUp(venue, till);
    await payCash(till, paid.id, 100);
    expect((await refusal(() => merge(till, target.id, paid.id))).message).toBe('Money was taken on the bill being merged in: settle it on its own');
  });

  it('puts the source back exactly as it was when the target refuses, so a retry starts over', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const many = (count: number) => Array.from({ length: count }, () => ({ dish_id: venue.dishes.croissant, qty: 1 }));
    const target = await ringUp(venue, till, many(60));
    const source = await ringUp(venue, till, many(50));
    await step('holdVenuePosOrder', till, source.id);
    const opId = op('merge');
    expect(await refusal(() => merge(till, target.id, source.id, opId))).toMatchObject({ code: 'POS_ORDER_CLOSED', message: 'A bill can hold at most 100 lines' });
    const back = await VenuePosOrderModel.findById(source.id).lean();
    expect(back).toMatchObject({ status: 'HELD', merged_into: null, void_reason: '' });
    expect(back?.ops).not.toContain(opId);
    expect((await VenuePosOrderModel.findById(target.id).lean())?.lines).toHaveLength(60);
  });
});

describe('reading bills', () => {
  it('lists each tab with its counts and searches by number, table or note', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const first = await ringUp(venue, till, [], { note: 'birthday' });
    const second = await ringUp(venue, till);
    await step('holdVenuePosOrder', till, second.id);
    const third = await ringUp(venue, till);
    await payCash(till, third.id, 56000);
    const read = (args: Record<string, unknown>) => Query.venuePosOrders({}, { venue_id: venue.venueId, deviceSession: till.session, ...args }, counter());
    const open = await read({});
    expect(open).toMatchObject({ total: 1, page: 1, page_size: 30, counts: { open: 1, held: 1, paid: 1, void: 0 } });
    expect(open.items.map((item) => item.id)).toEqual([first.id]);
    expect((await read({ status: 'PAID' })).items.map((item) => item.id)).toEqual([third.id]);
    expect((await read({ status: 'PAID', since: new Date(Date.now() + 60_000).toISOString() })).total).toBe(0);
    expect((await read({ status: 'HELD', search: '#002' })).items.map((item) => item.id)).toEqual([second.id]);
    expect((await read({ search: 'BIRTH' })).total).toBe(1);
    expect((await read({ search: '.*' })).total).toBe(0);
    expect((await read({ status: 'HELD', page: 2, page_size: 1 })).items).toEqual([]);
  });

  it('reads one bill with what its receipt prints', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    const read = await Query.venuePosOrder({}, { id: order.id, deviceSession: till.session }, counter());
    expect(read).toMatchObject({ id: order.id, receipt: { venue_name: 'Brew Lab', venue_area: 'Hazratganj, Lucknow', register_name: 'Counter 1', currency_symbol: expect.any(String) } });
    expect((await refusal(() => Query.venuePosOrder({}, { id: new Types.ObjectId().toHexString() }, venue.owner))).code).toBe('NOT_FOUND');
  });

  it('reads the menu in paise, with what is sold out', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const menu = await Query.venuePosMenu({}, { venue_id: venue.venueId, deviceSession: till.session }, counter());
    expect(menu).toMatchObject({ venue_id: venue.venueId, tax_mode: 'INCLUSIVE', gst_pct: 0 });
    const byName = new Map(menu.dishes.map((dish) => [dish.name, dish]));
    expect(byName.get('Cappuccino')).toMatchObject({ price_paise: 18000, station: 'BAR', category: 'Coffee', available: true, image_url: null, modifier_groups: [{ name: 'Milk', choose: 'ONE', required: false, options: [{ name: 'Oat', price_paise: 3000 }, { name: 'Almond', price_paise: 4000 }] }] });
    expect(byName.get('Cold Brew')?.sizes).toEqual([
      { name: 'Regular', ml: 250, price_paise: 16000 },
      { name: 'Large', ml: 400, price_paise: 20000 },
    ]);
    expect(byName.get('Brownie')).toMatchObject({ available: false, sold_out: true, station: 'KITCHEN' });
    expect(byName.get('Masala Chai')).toMatchObject({ available: false, sold_out: false });
  });
});

it('keeps the manager PIN out of every event it records', async () => {
  const venue = await makePosVenue();
  const till = await makeTill(venue);
  const order = await ringUp(venue, till);
  await Mutation.voidVenuePosOrder({}, { input: { order_id: order.id, client_op_id: op(), reason: 'Test', approval: managerApproval(till) }, deviceSession: till.session }, counter());
  const events = JSON.stringify(await VenuePosEventModel.find({}).lean());
  expect(events).not.toMatch(/"pin"/i);
});
