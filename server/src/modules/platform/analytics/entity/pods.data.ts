import { Types } from 'mongoose';
import { PodModel } from '@modules/pods/pod/pod.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { BouncerFeedbackModel } from '@modules/support/bouncer/bouncer.model';
import { dayKeyExpr, inRange } from './window';
import { loadHeldPods, loadOutcomes, sumPods, type HeldPod, type PodTotals } from './held-pods';
import { NO_CITY, type CityScope } from './city';
import * as sql from './pods.sql';
import { reportRows } from '@services/financeDb/financeDb.reports';

/**
 * Everything the Pods page reads for ONE period. The page loads it twice —
 * the chosen period and the one before — so every tile can show its change.
 */

export interface BookingRow {
  pod_id: Types.ObjectId;
  user_id: Types.ObjectId;
  joined_at: Date;
  seats?: number;
  source?: string;
}

export interface PodPeriod {
  held: HeldPod[];
  totals: PodTotals;
  bookings: BookingRow[];
  created: number;
  cancelled: number;
  backouts: number;
  revenue: number;
  payments: number;
  rating_sum: number;
  rating_count: number;
  unique_guests: number;
  returning_guests: number;
}

/** A cancelled spot on a free pod leaves the same date but is not a backout: no request, no attempt, no refund. */
const backedOutIn = (from: Date, to: Date, scope: CityScope) => ({
  backed_out_at: inRange(from, to),
  spot_cancelled_at: null,
  ...scope.pods,
});

/** Every booking made in the period, whatever became of it later. */
const loadBookings = (from: Date, to: Date, scope: CityScope) =>
  PodMemberModel.find({ joined_at: inRange(from, to), ...scope.pods })
    .select('pod_id user_id joined_at seats source')
    .lean<BookingRow[]>();

/** Guests who booked in the period, and how many of them had booked before it. */
async function guestCounts(bookings: readonly BookingRow[], from: Date) {
  const ids = [...new Set(bookings.map((row) => row.user_id.toHexString()))];
  if (ids.length === 0) return { unique: 0, returning: 0 };
  const returning = await PodMemberModel.distinct('user_id', {
    user_id: { $in: ids.map((id) => new Types.ObjectId(id)) },
    joined_at: { $lt: from },
  });
  return { unique: ids.length, returning: returning.length };
}

/** One city is a question for MongoDB: PostgreSQL does not know where a pod was. */
const ticketRows = <Row extends object>(scope: CityScope, question: string, values: readonly unknown[], inMongo: () => Promise<Row[]>) =>
  scope === NO_CITY ? reportRows(['payments'], question, values, inMongo) : inMongo();

interface SumRow {
  total: number;
  count: number;
}

const firstSum = (rows: SumRow[]) => rows[0] ?? { total: 0, count: 0 };

export async function loadPodPeriod(from: Date, to: Date, scope: CityScope = NO_CITY): Promise<PodPeriod> {
  const [held, bookings, created, cancelled, backouts, money, ratings] = await Promise.all([
    loadHeldPods(from, to, scope.location),
    loadBookings(from, to, scope),
    // Created counts every pod made in the period, including ones cancelled since.
    PodModel.countDocuments({ created_at: inRange(from, to), ...scope.location }).setOptions({ includeDeleted: true }),
    PodModel.countDocuments({ deleted_at: inRange(from, to), ...scope.location }),
    PodMemberModel.countDocuments(backedOutIn(from, to, scope)),
    ticketRows(scope, sql.TICKET_MONEY, [from, to], () =>
      PaymentModel.aggregate<SumRow>([
        { $match: { target_type: 'POD', status: 'SUCCESS', created_at: inRange(from, to), ...scope.pods } },
        { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
      ])
    ),
    BouncerFeedbackModel.aggregate<SumRow>([
      { $match: { created_at: inRange(from, to), ...scope.pods } },
      { $group: { _id: null, total: { $sum: '$rating' }, count: { $sum: 1 } } },
    ]),
  ]);
  const [outcomes, guests] = await Promise.all([loadOutcomes(held), guestCounts(bookings, from)]);
  const paid = firstSum(money);
  const rated = firstSum(ratings);
  return {
    held,
    totals: sumPods(held, outcomes),
    bookings,
    created,
    cancelled,
    backouts,
    revenue: Math.round(paid.total),
    payments: paid.count,
    rating_sum: rated.total,
    rating_count: rated.count,
    unique_guests: guests.unique,
    returning_guests: guests.returning,
  };
}

export interface DayRow {
  _id: string;
  value: number;
}

/** Per-day totals the trends need beyond what the period rows already hold. */
export async function loadPodDays(from: Date, to: Date, zone: string, scope: CityScope = NO_CITY) {
  const [cancelled, backouts, revenue] = await Promise.all([
    PodModel.aggregate<DayRow>([
      { $match: { deleted_at: inRange(from, to), ...scope.location } },
      { $group: { _id: dayKeyExpr('deleted_at', zone), value: { $sum: 1 } } },
    ]).option({ includeDeleted: true }),
    PodMemberModel.aggregate<DayRow>([
      { $match: backedOutIn(from, to, scope) },
      { $group: { _id: dayKeyExpr('backed_out_at', zone), value: { $sum: 1 } } },
    ]),
    ticketRows(scope, sql.TICKET_DAYS, [from, to, zone], () =>
      PaymentModel.aggregate<DayRow>([
        { $match: { target_type: 'POD', status: 'SUCCESS', created_at: inRange(from, to), ...scope.pods } },
        { $group: { _id: dayKeyExpr('created_at', zone), value: { $sum: '$total' } } },
      ])
    ),
  ]);
  return { cancelled, backouts, revenue };
}
