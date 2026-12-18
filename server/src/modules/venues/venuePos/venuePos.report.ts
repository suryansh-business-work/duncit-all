import type { Types } from 'mongoose';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { z } from 'zod';
import { VenueFoodOrderModel } from '@modules/venues/venueFood/venueFoodOrder.model';
import { idField, parseInput } from '@modules/venues/venueDevice/venueSmart.shared';
import { getAppTimeZone } from '@utils/app-time';
import { POS_LIMITS, POS_POWER } from './venuePos.constants';
import { badField, oid, posActor } from './venuePos.shared';
import { VenuePosOrderModel } from './venuePosOrder.model';
import type { PosCaller } from './venuePosOrder.service';

/**
 * The venue's sales: the counter's bills and the guests' paid QR food orders,
 * by the day they were paid in the venue's time zone. Money is counted when it
 * came in (a POS payment's confirmation, a QR order's payment); a PROCESSED
 * refund is taken off when it was processed; a refund still waiting for
 * approval or for Razorpay is not taken off. All of it is the venue's own
 * money — none of it is Duncit revenue.
 */

const DAY_MS = 86_400_000;
/** A QR order is paid within a day of being placed (the food sweep's capture window), which bounds its read by `created_at`. */
const QR_CAPTURE_WINDOW_MS = DAY_MS;
const QR_COUNTED = ['PAID', 'REFUND_PENDING', 'REFUNDED'];

const zoneField = z
  .string()
  .trim()
  .max(64)
  .refine((zone) => {
    try {
      formatInTimeZone(new Date(), zone, 'yyyy');
      return true;
    } catch {
      return false;
    }
  }, { message: 'Choose a valid time zone' });

const reportSchema = z.object({
  venue_id: idField('Choose a valid venue'),
  from: z.iso.date({ message: 'Choose a start date' }),
  to: z.iso.date({ message: 'Choose an end date' }),
  tz: zoneField.nullish(),
});

export interface SalesWindow {
  start: Date;
  end: Date;
  zone: string;
}

export interface SalesFigures {
  total_paise: number;
  gross_paise: number;
  refunds_paise: number;
  paid_orders: number;
  by_method: { method: 'UPI' | 'CASH' | 'CARD' | 'QR'; paise: number; count: number }[];
  hourly: { hour: number; paise: number }[];
}

const dayIndex = (day: string) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))) / DAY_MS;
const dayString = (index: number) => new Date(index * DAY_MS).toISOString().slice(0, 10);
/** Midnight starting a calendar day in `zone` (a DST day is 23 or 25 hours long, and that is right). */
const midnight = (index: number, zone: string) => fromZonedTime(`${dayString(index)}T00:00:00`, zone);

/** The window of whole days `from`..`to` in `zone`, and the same number of days just before it. */
export function windowsOf(from: string, to: string, zone: string): { current: SalesWindow; previous: SalesWindow; days: number } {
  const first = dayIndex(from);
  const days = dayIndex(to) - first + 1;
  if (days < 1) badField('to', 'The end date is before the start date');
  if (days > POS_LIMITS.reportDaysMax) badField('to', `Choose at most ${POS_LIMITS.reportDaysMax} days`);
  const start = midnight(first, zone);
  return {
    current: { start, end: midnight(first + days, zone), zone },
    previous: { start: midnight(first - days, zone), end: start, zone },
    days,
  };
}

type Bucket = { _id: { method: string; hour: number }; paise: number; count: number };

async function posPayments(venueId: Types.ObjectId, w: SalesWindow) {
  return VenuePosOrderModel.aggregate<Bucket>([
    { $match: { venue_id: venueId, 'payments.confirmed_at': { $gte: w.start, $lt: w.end } } },
    { $unwind: '$payments' },
    { $match: { 'payments.status': 'CONFIRMED', 'payments.confirmed_at': { $gte: w.start, $lt: w.end } } },
    {
      $group: {
        _id: { method: '$payments.method', hour: { $hour: { date: '$payments.confirmed_at', timezone: w.zone } } },
        paise: { $sum: '$payments.amount_paise' },
        count: { $sum: 1 },
      },
    },
  ]);
}

async function posRefunds(venueId: Types.ObjectId, w: SalesWindow) {
  const rows = await VenuePosOrderModel.aggregate<{ paise: number }>([
    { $match: { venue_id: venueId, 'refunds.processed_at': { $gte: w.start, $lt: w.end } } },
    { $unwind: '$refunds' },
    { $match: { 'refunds.status': 'PROCESSED', 'refunds.processed_at': { $gte: w.start, $lt: w.end } } },
    { $group: { _id: null, paise: { $sum: '$refunds.amount_paise' } } },
  ]);
  return rows[0]?.paise ?? 0;
}

async function qrOrders(venueId: Types.ObjectId, w: SalesWindow) {
  return VenueFoodOrderModel.aggregate<{ _id: { refunded: boolean; hour: number }; paise: number; count: number }>([
    {
      $match: {
        venue_id: venueId,
        created_at: { $gte: new Date(w.start.getTime() - QR_CAPTURE_WINDOW_MS), $lt: w.end },
        paid_at: { $gte: w.start, $lt: w.end },
        payment_status: { $in: QR_COUNTED },
      },
    },
    {
      $group: {
        _id: { refunded: { $eq: ['$payment_status', 'REFUNDED'] }, hour: { $hour: { date: '$paid_at', timezone: w.zone } } },
        paise: { $sum: '$total_paise' },
        count: { $sum: 1 },
      },
    },
  ]);
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** Everything the report says about one window. */
export async function salesFigures(venueId: Types.ObjectId, w: SalesWindow): Promise<SalesFigures> {
  const [payments, refundsPaise, qr, posPaid] = await Promise.all([
    posPayments(venueId, w),
    posRefunds(venueId, w),
    qrOrders(venueId, w),
    VenuePosOrderModel.countDocuments({ venue_id: venueId, status: 'PAID', paid_at: { $gte: w.start, $lt: w.end } }),
  ]);
  const method = (name: 'UPI' | 'CASH' | 'CARD') => payments.filter((row) => row._id.method === name);
  const by_method = [
    ...(['UPI', 'CASH', 'CARD'] as const).map((name) => ({ method: name, paise: sum(method(name).map((r) => r.paise)), count: sum(method(name).map((r) => r.count)) })),
    { method: 'QR' as const, paise: sum(qr.map((r) => r.paise)), count: sum(qr.map((r) => r.count)) },
  ];
  const qrRefunds = sum(qr.filter((row) => row._id.refunded).map((row) => row.paise));
  const gross = sum(by_method.map((row) => row.paise));
  const hourly = Array.from({ length: 24 }, (_unused, hour) => ({
    hour,
    paise: sum(payments.filter((row) => row._id.hour === hour).map((row) => row.paise)) + sum(qr.filter((row) => row._id.hour === hour).map((row) => row.paise)),
  }));
  return {
    total_paise: gross - refundsPaise - qrRefunds,
    gross_paise: gross,
    refunds_paise: refundsPaise + qrRefunds,
    paid_orders: posPaid + sum(qr.filter((row) => !row._id.refunded).map((row) => row.count)),
    by_method,
    hourly,
  };
}

/** Average bill in whole paise (half up), or null with nothing paid. */
export const averageOf = (total: number, orders: number) => (orders > 0 ? Math.floor((total * 2 + orders) / (orders * 2)) : null);

/** Change against the previous window in percent, one decimal; null when there was nothing to compare with. */
export const changePct = (now: number, before: number) => (before > 0 ? Math.round(((now - before) * 1000) / before) / 10 : null);

export async function salesReport(venueId: Types.ObjectId, from: string, to: string, zone: string) {
  const { current, previous, days } = windowsOf(from, to, zone);
  const [now, before] = await Promise.all([salesFigures(venueId, current), salesFigures(venueId, previous)]);
  return {
    venue_id: venueId.toHexString(),
    from,
    to,
    tz: zone,
    days,
    ...now,
    average_order_paise: averageOf(now.total_paise, now.paid_orders),
    previous_total_paise: before.total_paise,
    vs_previous_pct: changePct(now.total_paise, before.total_paise),
  };
}

export const venuePosReportService = {
  async sales(caller: PosCaller, raw: unknown) {
    const input = parseInput(reportSchema, raw);
    const actor = await posActor(caller.ctx, input.venue_id, caller.session, POS_POWER.insights);
    return salesReport(oid(actor.venueId), input.from, input.to, input.tz || getAppTimeZone());
  },

  /** Home: today so far against yesterday, and what is still open at the counter. */
  async today(caller: PosCaller, venueIdRaw: string) {
    const actor = await posActor(caller.ctx, venueIdRaw, caller.session, POS_POWER.insights);
    const venueId = oid(actor.venueId);
    const zone = getAppTimeZone();
    const day = formatInTimeZone(new Date(), zone, 'yyyy-MM-dd');
    const [report, open, held, refundsWaiting] = await Promise.all([
      salesReport(venueId, day, day, zone),
      VenuePosOrderModel.countDocuments({ venue_id: venueId, status: 'OPEN' }),
      VenuePosOrderModel.countDocuments({ venue_id: venueId, status: 'HELD' }),
      VenuePosOrderModel.countDocuments({ venue_id: venueId, 'refunds.status': 'PENDING' }),
    ]);
    return { ...report, open_bills: open, held_bills: held, refunds_waiting: refundsWaiting };
  },
};
