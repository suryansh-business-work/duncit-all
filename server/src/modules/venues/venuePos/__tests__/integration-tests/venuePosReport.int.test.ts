/**
 * The venue's sales report and Home numbers, against the in-memory database:
 * counter money by when it was confirmed, paid QR food orders by when they were
 * paid, processed refunds taken off when processed (waiting ones are not),
 * against the same number of days just before, by hour in the venue's zone.
 */
import { Types } from 'mongoose';
import { pairDevice, refusal, seedFoodOrder, setVenueSmartFlags } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import type { FoodPaymentStatus } from '@modules/venues/venueFood/venueFoodOrder.model';
import { averageOf, changePct, windowsOf } from '../../venuePos.report';
import { VenuePosOrderModel } from '../../venuePosOrder.model';
import { Mutation, Query, counter, initPosModels, makePosVenue, makeTill, op, payCash, ringUp, type PosVenue, type Till } from '../posTestKit';

beforeAll(initPosModels);
beforeEach(() => setVenueSmartFlags(true));

const at = (iso: string) => new Date(iso);
const oid = (id: string) => new Types.ObjectId(id);

/** Pin when a bill's payments were confirmed and when it was paid. */
async function stamp(orderId: string, confirmed: Date[], paidAt: Date | null) {
  const set: Record<string, Date | null> = { paid_at: paidAt };
  confirmed.forEach((when, index) => {
    set[`payments.${index}.confirmed_at`] = when;
  });
  await VenuePosOrderModel.collection.updateOne({ _id: oid(orderId) }, { $set: set });
}

async function addUpi(orderId: string, till: Till, amount: number, confirmedAt: Date) {
  await VenuePosOrderModel.collection.updateOne(
    { _id: oid(orderId) },
    {
      $push: {
        payments: {
          _id: new Types.ObjectId(),
          method: 'UPI',
          amount_paise: amount,
          status: 'CONFIRMED',
          client_op_id: op('upi'),
          register_id: oid(till.registerId),
          shift_id: oid(till.shiftId),
          recorded_by: 'Counter phone',
          created_at: confirmedAt,
          confirmed_at: confirmedAt,
        },
      } as never,
    }
  );
}

async function addRefund(orderId: string, amount: number, status: string, processedAt: Date | null) {
  await VenuePosOrderModel.collection.updateOne(
    { _id: oid(orderId) },
    {
      $push: {
        refunds: {
          _id: new Types.ObjectId(),
          amount_paise: amount,
          reason: 'Cold coffee',
          method: 'CASH_DRAWER',
          payment_id: null,
          allocation: [],
          status,
          client_op_id: op('refund'),
          requested_by: 'Counter phone',
          requested_at: processedAt ?? new Date(),
          processed_at: processedAt,
        },
      } as never,
    }
  );
}

async function qrPaid(venue: PosVenue, payment: FoodPaymentStatus, createdAt: Date, paidAt: Date | null) {
  await seedFoodOrder(venue.venueId, 'T1', { payment, paidAt, createdAt });
}

/**
 * 10 Dec 2026 in Asia/Kolkata runs 09 Dec 18:30Z – 10 Dec 18:30Z.
 *  Bill #001: ₹300 cash at 09:30 IST + ₹260 UPI at 10:30 IST, paid; ₹50 cash refund processed, ₹10 waiting, ₹20 at Razorpay.
 *  Bill #002: ₹140 card at 17:30 IST.
 *  Bill #003: ₹400 cash on 9 Dec (the previous window).
 *  Bill #004: ₹100 cash at 11 Dec 00:00 IST (the next day).
 *  QR: ₹180 paid 13:30, ₹180 refunded 14:30, ₹180 refund pending 15:00, ₹180 placed 8 Dec paid 10 Dec 08:30 IST, one unpaid.
 */
async function seedSales() {
  const venue = await makePosVenue();
  const till = await makeTill(venue);
  const a = await ringUp(venue, till);
  await payCash(till, a.id, 30000);
  await addUpi(a.id, till, 26000, at('2026-12-10T05:00:00Z'));
  await VenuePosOrderModel.updateOne({ _id: oid(a.id) }, { $set: { status: 'PAID' } });
  await stamp(a.id, [at('2026-12-10T04:00:00Z')], at('2026-12-10T05:00:00Z'));
  await addRefund(a.id, 5000, 'PROCESSED', at('2026-12-10T13:00:00Z'));
  await addRefund(a.id, 1000, 'PENDING', null);
  await addRefund(a.id, 2000, 'PROCESSING', null);

  const b = await ringUp(venue, till, [{ dish_id: venue.dishes.croissant, qty: 1 }]);
  await Mutation.recordVenuePosCardPayment({}, { input: { order_id: b.id, client_op_id: op('card'), amount_paise: 14000, card_reference: 'SLIP-77' }, deviceSession: till.session }, counter());
  await stamp(b.id, [at('2026-12-10T12:00:00Z')], at('2026-12-10T12:00:00Z'));

  const c = await ringUp(venue, till, [{ dish_id: venue.dishes.cappuccino, qty: 2, modifiers: [{ group: 'Milk', option: 'Oat' }] }, { dish_id: venue.dishes.coldBrew, size: 'Large', qty: 1 }]);
  await payCash(till, c.id, 62000);
  await VenuePosOrderModel.updateOne({ _id: oid(c.id) }, { $set: { total_paise: 40000 } });
  await VenuePosOrderModel.collection.updateOne({ _id: oid(c.id) }, { $set: { 'payments.0.amount_paise': 40000 } });
  await stamp(c.id, [at('2026-12-09T06:00:00Z')], at('2026-12-09T06:00:00Z'));

  const d = await ringUp(venue, till, [{ dish_id: venue.dishes.croissant, qty: 1 }]);
  await payCash(till, d.id, 14000);
  await VenuePosOrderModel.collection.updateOne({ _id: oid(d.id) }, { $set: { 'payments.0.amount_paise': 10000 } });
  await stamp(d.id, [at('2026-12-10T18:30:00Z')], at('2026-12-10T18:30:00Z'));

  await qrPaid(venue, 'PAID', at('2026-12-10T07:55:00Z'), at('2026-12-10T08:00:00Z'));
  await qrPaid(venue, 'REFUNDED', at('2026-12-10T08:55:00Z'), at('2026-12-10T09:00:00Z'));
  await qrPaid(venue, 'REFUND_PENDING', at('2026-12-10T09:25:00Z'), at('2026-12-10T09:30:00Z'));
  await qrPaid(venue, 'PAID', at('2026-12-08T10:00:00Z'), at('2026-12-10T03:00:00Z'));
  await qrPaid(venue, 'PENDING', at('2026-12-10T10:00:00Z'), null);
  return { venue, till };
}

const report = (venue: PosVenue, args: { from: string; to: string; tz?: string | null }, session: string | null = null) =>
  Query.venueSalesReport({}, { venue_id: venue.venueId, ...args, deviceSession: session }, session ? counter() : venue.owner);

describe('the sales report', () => {
  it('adds up a day: by method, refunds, orders, average, against the day before', async () => {
    const { venue } = await seedSales();
    const day = await report(venue, { from: '2026-12-10', to: '2026-12-10', tz: 'Asia/Kolkata' });
    expect(day).toMatchObject({
      venue_id: venue.venueId,
      from: '2026-12-10',
      to: '2026-12-10',
      tz: 'Asia/Kolkata',
      days: 1,
      gross_paise: 124000,
      refunds_paise: 23000,
      total_paise: 101000,
      paid_orders: 4,
      average_order_paise: 25250,
      previous_total_paise: 40000,
      vs_previous_pct: 152.5,
    });
    expect(day.by_method).toEqual([
      { method: 'UPI', paise: 26000, count: 1 },
      { method: 'CASH', paise: 30000, count: 1 },
      { method: 'CARD', paise: 14000, count: 1 },
      { method: 'QR', paise: 54000, count: 3 },
    ]);
  });

  it('files each payment under its hour in the report’s zone', async () => {
    const { venue } = await seedSales();
    const ist = await report(venue, { from: '2026-12-10', to: '2026-12-10', tz: 'Asia/Kolkata' });
    expect(ist.hourly).toHaveLength(24);
    const filled = ist.hourly.filter((hour) => hour.paise > 0).map((hour) => [hour.hour, hour.paise]);
    expect(filled).toEqual([
      [9, 30000],
      [10, 26000],
      [13, 18000],
      [14, 18000],
      [15, 18000],
      [17, 14000],
    ]);
    const utc = await report(venue, { from: '2026-12-10', to: '2026-12-10', tz: 'UTC' });
    expect(utc.hourly[4].paise).toBe(30000);
    expect(utc.hourly[18].paise).toBe(10000);
    expect(utc.by_method.find((row) => row.method === 'CASH')).toEqual({ method: 'CASH', paise: 40000, count: 2 });
  });

  it('leaves out a QR order placed more than a day before the window, even when it was paid inside it (the capture window bounds the read)', async () => {
    const { venue } = await seedSales();
    const day = await report(venue, { from: '2026-12-10', to: '2026-12-10', tz: 'Asia/Kolkata' });
    expect(day.hourly[8].paise).toBe(0);
    expect(day.by_method.find((row) => row.method === 'QR')?.count).toBe(3);
  });

  it('reads the app’s zone when none is given, and answers an empty window with nothing to compare', async () => {
    const { venue } = await seedSales();
    const quiet = await report(venue, { from: '2027-01-01', to: '2027-01-02' });
    expect(quiet).toMatchObject({ tz: 'Asia/Kolkata', days: 2, total_paise: 0, paid_orders: 0, average_order_paise: null, previous_total_paise: 0, vs_previous_pct: null });
  });

  it('refuses a window that ends before it starts, is longer than 92 days, or a bad date or zone', async () => {
    const venue = await makePosVenue();
    expect((await refusal(() => report(venue, { from: '2026-12-10', to: '2026-12-09' }))).fields).toEqual({ to: 'The end date is before the start date' });
    expect((await refusal(() => report(venue, { from: '2026-01-01', to: '2026-04-03' }))).fields).toEqual({ to: 'Choose at most 92 days' });
    expect((await report(venue, { from: '2026-01-01', to: '2026-04-02' })).days).toBe(92);
    expect(await refusal(() => report(venue, { from: '10/12/2026', to: '2026-12-10' }))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'Choose a start date' });
    expect(await refusal(() => report(venue, { from: '2026-12-10', to: '2026-12-10', tz: 'Mars/Olympus' }))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'Choose a valid time zone' });
  });

  it('is read by the owner and the manager’s phone, not by a register', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    const manager = await pairDevice(venue, 'MANAGER');
    expect((await report(venue, { from: '2026-12-10', to: '2026-12-10' }, manager.session)).total_paise).toBe(0);
    expect((await refusal(() => report(venue, { from: '2026-12-10', to: '2026-12-10' }, till.session))).code).toBe('VENUE_DEVICE_FORBIDDEN');
  });
});

describe('Home: today so far', () => {
  it('counts today’s money and what is still open at the counter', async () => {
    const venue = await makePosVenue();
    const till = await makeTill(venue);
    await ringUp(venue, till);
    const held = await ringUp(venue, till);
    await Mutation.holdVenuePosOrder({}, { input: { order_id: held.id, client_op_id: op() }, deviceSession: till.session }, counter());
    const paid = await ringUp(venue, till);
    await payCash(till, paid.id, 56000);
    await addRefund(paid.id, 1000, 'PENDING', null);
    const today = await Query.venueTodaySummary({}, { venue_id: venue.venueId }, venue.owner);
    expect(today).toMatchObject({ total_paise: 56000, paid_orders: 1, average_order_paise: 56000, previous_total_paise: 0, vs_previous_pct: null, open_bills: 1, held_bills: 1, refunds_waiting: 1, tz: 'Asia/Kolkata' });
    expect(today.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect((await refusal(() => Query.venueTodaySummary({}, { venue_id: venue.venueId, deviceSession: till.session }, counter()))).code).toBe('VENUE_DEVICE_FORBIDDEN');
  });
});

describe('the report’s arithmetic', () => {
  it('lays whole days in the zone, a daylight-saving day being 23 hours', () => {
    const spring = windowsOf('2026-03-08', '2026-03-08', 'America/New_York');
    expect(spring.current.start.toISOString()).toBe('2026-03-08T05:00:00.000Z');
    expect(spring.current.end.toISOString()).toBe('2026-03-09T04:00:00.000Z');
    expect(spring.previous.start.toISOString()).toBe('2026-03-07T05:00:00.000Z');
    expect(spring.previous.end).toEqual(spring.current.start);
    const three = windowsOf('2026-12-01', '2026-12-03', 'Asia/Kolkata');
    expect(three.days).toBe(3);
    expect(three.current.end.toISOString()).toBe('2026-12-03T18:30:00.000Z');
    expect(three.previous.start.toISOString()).toBe('2026-11-27T18:30:00.000Z');
  });

  it('rounds the average half up and the change to one decimal', () => {
    expect(averageOf(101000, 4)).toBe(25250);
    expect(averageOf(5, 2)).toBe(3);
    expect(averageOf(7, 3)).toBe(2);
    expect(averageOf(0, 0)).toBeNull();
    expect(changePct(150, 100)).toBe(50);
    expect(changePct(1, 3)).toBe(-66.7);
    expect(changePct(500, 0)).toBeNull();
  });
});
