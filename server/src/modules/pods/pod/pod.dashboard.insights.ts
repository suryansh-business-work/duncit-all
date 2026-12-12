/**
 * The Pods dashboard's charts: what kind of pods run, where the money comes in
 * day by day, which pods people look at, and which upcoming pods are short of
 * the people they need.
 *
 * Kept apart from pod.dashboard.ts (the counts and lists it already had) so
 * each read stays small. Everything windowed covers pods DATED in the window,
 * the same as the seats figure; the attention figures are live.
 */
import { Types } from 'mongoose';
import { PodModel } from './pod.model';
import { CategoryModel } from '@modules/pods/category/category.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { podMinPeople } from './pod.minPeople';

const LIVE = { deleted_at: null } as const;
/** How many upcoming pods the below-minimum check reads at most, soonest first. */
const UPCOMING_SCAN_LIMIT = 500;
const LIST_LIMIT = 6;
const CATEGORY_LIMIT = 8;

export interface DashboardSlice {
  key: string;
  label: string;
  count: number;
  seats: number;
}

/** One `$group` bucket: the grouped value and its pods and seats. */
interface SliceRow {
  _id: unknown;
  count: number;
  seats: number;
}

/** The fields a dashboard pod row is built from (ROW_FIELDS), plus what the minimum reads. */
export interface DashboardPodRow {
  _id: Types.ObjectId;
  pod_id?: string | null;
  pod_title?: string | null;
  pod_date_time?: Date | null;
  no_of_spots?: number | null;
  pod_attendees?: unknown[];
  extra_seats?: number;
  pod_hits?: number | null;
  club_id?: Types.ObjectId | null;
  venue_id?: Types.ObjectId | null;
  pod_mode?: string | null;
  min_paid_guests?: number | null;
  /** Set on the below-minimum list only. */
  min_people?: number;
}

const SEATS = {
  $add: [{ $size: { $ifNull: ['$pod_attendees', []] } }, { $ifNull: ['$extra_seats', 0] }],
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The last `days` UTC days up to `end`, each with the value found for it or
 * `empty`. UTC because the aggregates bucket with `$dateToString` in UTC: keys
 * built from a LOCAL midnight were a day behind on a server not set to UTC, so
 * the chart never reached today.
 */
export function fillDays<T>(days: number, byDate: Map<string, T>, empty: T, end = new Date()): Array<{ date: string; value: T }> {
  const out: Array<{ date: string; value: T }> = [];
  for (let back = days - 1; back >= 0; back -= 1) {
    const date = new Date(end.getTime() - back * DAY_MS).toISOString().slice(0, 10);
    out.push({ date, value: byDate.get(date) ?? empty });
  }
  return out;
}

/** Paid vs free and in person vs online, for pods dated in the window. */
export async function mixSince(from: Date): Promise<{ by_type: DashboardSlice[]; by_mode: DashboardSlice[] }> {
  // A $facet always answers exactly one document, empty platform or not.
  const [{ type, mode }] = await PodModel.aggregate<{ type: SliceRow[]; mode: SliceRow[] }>([
    { $match: { ...LIVE, pod_date_time: { $gte: from } } },
    {
      $facet: {
        type: [{ $group: { _id: { $ifNull: ['$pod_type', 'PAID'] }, count: { $sum: 1 }, seats: { $sum: SEATS } } }],
        mode: [{ $group: { _id: { $ifNull: ['$pod_mode', 'PHYSICAL'] }, count: { $sum: 1 }, seats: { $sum: SEATS } } }],
      },
    },
  ]);
  const slices = (rows: SliceRow[]): DashboardSlice[] =>
    rows
      .map((r) => ({ key: String(r._id), label: String(r._id), count: r.count, seats: r.seats }))
      .sort((a, b) => b.count - a.count);
  return { by_type: slices(type), by_mode: slices(mode) };
}

/** The activities (club sub-categories) with the most pods dated in the window. */
export async function categoriesSince(from: Date): Promise<DashboardSlice[]> {
  const rows = await PodModel.aggregate<{ _id: Types.ObjectId | null; count: number; seats: number }>([
    { $match: { ...LIVE, pod_date_time: { $gte: from } } },
    { $project: { club_id: 1, seats: SEATS } },
    { $lookup: { from: 'clubs', localField: 'club_id', foreignField: '_id', as: 'club' } },
    { $group: { _id: { $arrayElemAt: ['$club.category_id', 0] }, count: { $sum: 1 }, seats: { $sum: '$seats' } } },
    { $sort: { count: -1 } },
    { $limit: CATEGORY_LIMIT },
  ]);
  const ids = rows.map((r) => r._id).filter((id): id is Types.ObjectId => !!id);
  const names = new Map(
    (await CategoryModel.find({ _id: { $in: ids } }).select('name').lean<Array<{ _id: Types.ObjectId; name?: string }>>()).map(
      (c) => [String(c._id), c.name]
    )
  );
  return rows.map((r) => {
    const key = r._id ? String(r._id) : 'NONE';
    return { key, label: names.get(key) ?? key, count: r.count, seats: r.seats };
  });
}

/** Money pods took per day in the window (successful payments, by payment date). */
export async function revenueTrendSince(from: Date, days: number): Promise<Array<{ date: string; amount: number }>> {
  const rows = await PaymentModel.aggregate<{ _id: string; amount: number }>([
    { $match: { target_type: 'POD', pod_id: { $ne: null }, status: 'SUCCESS', created_at: { $gte: from } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$created_at' } }, amount: { $sum: '$total' } } },
  ]);
  const byDate = new Map(rows.map((r) => [r._id, Math.round(r.amount)]));
  return fillDays(days, byDate, 0).map(({ date, value }) => ({ date, amount: value }));
}

const ROW_FIELDS = 'pod_id pod_title pod_date_time no_of_spots pod_attendees extra_seats pod_hits';

/** The pods dated in the window that were opened most. */
export async function mostViewedSince(from: Date): Promise<DashboardPodRow[]> {
  return PodModel.find({ ...LIVE, pod_date_time: { $gte: from }, pod_hits: { $gt: 0 } })
    .sort({ pod_hits: -1, pod_date_time: 1 })
    .limit(LIST_LIMIT)
    .select(ROW_FIELDS)
    .lean<DashboardPodRow[]>();
}

/**
 * Live upcoming pods with fewer people than they need (Pod.min_people), the
 * soonest first. The minimum is the same one every pods table shows.
 */
export async function belowMinimumUpcoming(now: Date): Promise<{ count: number; pods: DashboardPodRow[] }> {
  const pods = await PodModel.find({ ...LIVE, completed_at: null, is_active: true, pod_date_time: { $gte: now } })
    .sort({ pod_date_time: 1 })
    .limit(UPCOMING_SCAN_LIMIT)
    .select(`${ROW_FIELDS} club_id venue_id pod_mode min_paid_guests`)
    .lean<DashboardPodRow[]>();
  const carrier = {};
  const checked = await Promise.all(
    pods.map(async (pod): Promise<DashboardPodRow | null> => {
      const { min_people } = await podMinPeople(carrier, pod);
      const seats = (pod.pod_attendees?.length ?? 0) + (pod.extra_seats ?? 0);
      return seats < min_people ? { ...pod, min_people } : null;
    })
  );
  const short = checked.filter((pod): pod is DashboardPodRow => pod !== null);
  return { count: short.length, pods: short.slice(0, LIST_LIMIT) };
}

/** Upcoming pods the cancellation sweep has flagged right now. */
export const atRiskCount = (): Promise<number> =>
  PodModel.countDocuments({ ...LIVE, 'cancellation_risk.at_risk': true });
