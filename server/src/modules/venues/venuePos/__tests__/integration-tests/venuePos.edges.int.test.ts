/**
 * The edges of the POS, against the in-memory database: a menu and a venue
 * saved before the POS existed, a coupon's date window, a merge resumed after
 * the process died between its two writes, a UPI QR Razorpay sent without a
 * picture, and the guarded writes giving up only after their retries.
 */
jest.mock('@modules/finance/payment/razorpay.qrCode');

import { Types } from 'mongoose';
import * as qrCode from '@modules/finance/payment/razorpay.qrCode';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { refusal, setVenueSmartFlags } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { VenueFoodCouponModel } from '@modules/venues/venueFood/venueFoodCoupon.model';
import { VenuePosOrderModel } from '../../venuePosOrder.model';
import { changeOrder } from '../../venuePosOrder.write';
import { VenueRegisterModel } from '../../venueRegister.model';
import { Mutation, Query, counter, initPosModels, makePosVenue, makeTill, op, ringUp, type PosVenue, type Till } from '../posTestKit';

const qr = jest.mocked(qrCode);

beforeAll(initPosModels);
beforeEach(() => setVenueSmartFlags(true));
afterEach(() => jest.restoreAllMocks());

const venueKey = (venue: PosVenue) => ({ _id: new Types.ObjectId(venue.venueId) });

describe('a menu and a venue saved before the POS', () => {
  it('reads and rings a dish without a station, sizes, modifiers or heading as a one-size kitchen dish', async () => {
    const venue = await makePosVenue();
    await VenueModel.collection.updateOne(
      { ...venueKey(venue), 'food_menu._id': new Types.ObjectId(venue.dishes.croissant) },
      { $unset: { 'food_menu.$.station': '', 'food_menu.$.sizes': '', 'food_menu.$.modifier_groups': '', 'food_menu.$.category': '' } }
    );
    await VenueModel.collection.updateOne(
      { ...venueKey(venue), 'food_menu._id': new Types.ObjectId(venue.dishes.coldBrew) },
      { $unset: { 'food_menu.$.sizes.0.ml': '' } }
    );
    const till = await makeTill(venue);
    const menu = await Query.venuePosMenu({}, { venue_id: venue.venueId, deviceSession: till.session }, counter());
    const byName = new Map(menu.dishes.map((dish) => [dish.name, dish]));
    expect(byName.get('Croissant')).toMatchObject({ category: '', station: 'KITCHEN', sizes: [], modifier_groups: [], price_paise: 14000 });
    expect(byName.get('Cold Brew')?.sizes[0]).toEqual({ name: 'Regular', ml: null, price_paise: 16000 });
    const order = await ringUp(venue, till, [{ dish_id: venue.dishes.croissant, qty: 2 }]);
    expect(order.lines[0]).toMatchObject({ station: 'KITCHEN', size: null, modifiers: [], line_paise: 28000 });
  });

  it('prints a receipt for a venue without a name or area, and a register since removed', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    await VenueModel.collection.updateOne(venueKey(venue), { $unset: { venue_name: '', locality: '', city: '', food_menu: '' } });
    await VenueRegisterModel.deleteOne({ _id: new Types.ObjectId(till.registerId) });
    const read = await Query.venuePosOrder({}, { id: order.id }, venue.owner);
    expect(read.receipt).toMatchObject({ venue_name: '', venue_area: null, register_name: '' });
    expect((await Query.venuePosMenu({}, { venue_id: venue.venueId }, venue.owner)).dishes).toEqual([]);
    expect((await refusal(() => Mutation.voidVenuePosOrder({}, { input: { order_id: order.id, client_op_id: op(), reason: 'Gone' } }, venue.owner)))).toMatchObject({
      code: 'NOT_FOUND',
      message: 'Register not found',
    });
  });

  it('answers NOT_FOUND for a bill whose venue was deleted', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    await VenueModel.collection.deleteOne(venueKey(venue));
    expect(await refusal(() => Query.venuePosOrder({}, { id: order.id, deviceSession: till.session }, counter()))).toMatchObject({ code: 'NOT_FOUND', message: 'Venue not found' });
  });

  it('rings a bill up with no lines at all, the way the register opens a table', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await Mutation.createVenuePosOrder({}, { input: { venue_id: venue.venueId, register_id: till.registerId, client_op_id: op(), type: 'DINE_IN' }, deviceSession: till.session }, counter());
    expect(order).toMatchObject({ lines: [], total_paise: 0, status: 'OPEN' });
  });
});

describe('a coupon’s date window', () => {
  it('refuses a coupon that has not started and takes one inside its window', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue, { managerApproval: false });
    const hour = 3_600_000;
    await VenueFoodCouponModel.create([
      { venue_id: new Types.ObjectId(venue.venueId), code: 'SOON', discount_pct: 10, is_active: true, valid_from: new Date(Date.now() + hour) },
      { venue_id: new Types.ObjectId(venue.venueId), code: 'NOW', discount_pct: 20, is_active: true, valid_from: new Date(Date.now() - hour), valid_until: new Date(Date.now() + hour) },
    ]);
    const order = await ringUp(venue, till);
    const apply = (code: string) =>
      Mutation.applyVenuePosDiscount({}, { input: { order_id: order.id, client_op_id: op(), kind: 'COUPON', coupon_code: code, reason: 'Promo' }, deviceSession: till.session }, counter());
    expect((await refusal(() => apply('soon'))).fields).toEqual({ coupon_code: 'That coupon is not valid right now' });
    expect(await apply('now')).toMatchObject({ discount_paise: 11200, total_paise: 44800 });
  });
});

describe('a merge cut off between its two writes', () => {
  it('finishes onto the target when retried after the source was already voided as merged', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const target = await ringUp(venue, till, [{ dish_id: venue.dishes.croissant, qty: 1 }]);
    const source = await ringUp(venue, till, [{ dish_id: venue.dishes.cappuccino, qty: 1 }]);
    const opId = op('merge');
    await VenuePosOrderModel.updateOne(
      { _id: new Types.ObjectId(source.id) },
      { $set: { status: 'VOID', merged_into: new Types.ObjectId(target.id), void_reason: 'Merged into #001' }, $push: { ops: opId }, $inc: { version: 1 } }
    );
    const merged = await Mutation.mergeVenuePosOrders({}, { input: { target_order_id: target.id, source_order_id: source.id, client_op_id: opId }, deviceSession: till.session }, counter());
    expect(merged.lines.map((line) => line.name)).toEqual(['Croissant', 'Cappuccino']);
    expect(merged.total_paise).toBe(32000);
    const read = await Query.venuePosOrder({}, { id: source.id, deviceSession: till.session }, counter());
    expect(read).toMatchObject({ status: 'VOID', merged_into: target.id });
  });
});

describe('a UPI QR without a picture', () => {
  it('shows no QR image while it waits, rather than an empty link', async () => {
    const venue = await makePosVenue();
    const till: Till = await makeTill(venue);
    qr.createRazorpayUpiQr.mockResolvedValue({ id: 'qr_blank', image_url: '', status: 'active', close_by: Math.floor(Date.now() / 1000) + 900, close_reason: null, payment_amount: 56000 });
    const order = await ringUp(venue, till);
    const started = await Mutation.startVenuePosUpiPayment({}, { input: { order_id: order.id, client_op_id: op('upi'), amount_paise: 56000 }, deviceSession: till.session }, counter());
    expect(started.payment).toMatchObject({ status: 'PENDING', qr_image_url: null, qr_close_by: expect.any(String) });
  });
});

describe('one station, several lines', () => {
  it('prints the croissants of one send on a single kitchen ticket', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till, [{ dish_id: venue.dishes.croissant, qty: 1 }, { dish_id: venue.dishes.croissant, qty: 2, note: 'Warm' }]);
    const sent = await Mutation.sendVenuePosKot({}, { input: { order_id: order.id, client_op_id: op('kot') }, deviceSession: till.session }, counter());
    expect(sent.kots).toHaveLength(1);
    expect(sent.kots[0]).toMatchObject({ station: 'KITCHEN' });
    expect(sent.kots[0].lines.map((line) => [line.qty, line.note])).toEqual([[1, null], [2, 'Warm']]);
  });

  it('prints nothing for an item added after a send when that send is retried, and leaves it for the next send', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const order = await ringUp(venue, till);
    const sendWith = (opId: string) => Mutation.sendVenuePosKot({}, { input: { order_id: order.id, client_op_id: opId }, deviceSession: till.session }, counter());
    const opId = op('kot');
    const first = await sendWith(opId);
    await Mutation.updateVenuePosOrderLines(
      {},
      { input: { order_id: order.id, client_op_id: op(), lines: [{ dish_id: venue.dishes.croissant, qty: 1 }] }, deviceSession: till.session },
      counter()
    );
    const retried = await sendWith(opId);
    expect(retried.new_kot_ids).toEqual([]);
    expect(retried.kots.map((kot) => kot.id)).toEqual(first.kots.map((kot) => kot.id));
    expect(retried.order.lines.map((line) => line.sent)).toEqual([true, true, false]);
    expect((await sendWith(op('kot'))).new_kot_ids).toHaveLength(1);
  });
});

describe('the guarded writes', () => {
  it('gives up with POS_CONFLICT after three bills changed under it', async () => {
    const venue = await makePosVenue();
    const order = await ringUp(venue, await makeTill(venue));
    jest.spyOn(VenuePosOrderModel, 'findOneAndUpdate').mockResolvedValue(null);
    expect(await refusal(() => changeOrder(new Types.ObjectId(order.id), op(), () => ({})))).toMatchObject({ code: 'POS_CONFLICT' });
    expect(VenuePosOrderModel.findOneAndUpdate).toHaveBeenCalledTimes(3);
  });

  it('answers POS_CONFLICT when a duplicate number beat the create, and passes any other failure on', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const create = jest.spyOn(VenuePosOrderModel, 'create');
    create.mockRejectedValueOnce(Object.assign(new Error('E11000 duplicate key: order_no'), { code: 11000 }));
    expect((await refusal(() => ringUp(venue, till))).code).toBe('POS_CONFLICT');
    create.mockRejectedValueOnce(new Error('primary stepped down'));
    expect((await refusal(() => ringUp(venue, till))).message).toBe('primary stepped down');
  });
});
