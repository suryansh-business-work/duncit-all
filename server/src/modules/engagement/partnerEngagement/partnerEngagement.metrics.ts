import { Types, type Model } from 'mongoose';
import { PodModel } from '@modules/pods/pod/pod.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { EXCLUDED_ORDER_STATUSES } from '@modules/venues/partnerDashboard/partnerDashboard.service';
import { UserModel } from '@modules/access/user/user.model';
import { AppEventModel } from '@modules/platform/analytics/appEvent.model';
import { AppSessionModel } from '@modules/platform/analytics/appSession.model';
import { TelemetryLogModel } from '@modules/platform/telemetry/telemetry.model';
import { TicketModel } from '@modules/support/ticket/ticket.model';
import { StatusReportModel } from '@modules/platform/statusReport/statusReport.model';
import { UserContactActionModel } from '@modules/access/user/userContactAction.model';

/**
 * The engagement numbers, each read for every partner in ONE aggregation and
 * handed back as a map by id: a refresh of thousands of partners is a handful
 * of queries, never one per partner.
 */

const DAY_MS = 86_400_000;
export const RECENT_DAYS = 30;
/** How far back the clickstream is read for a partner's latest event. */
const EVENT_LOOKBACK_DAYS = 90;
const OPEN_TICKET_STATUSES = ['OPEN', 'PENDING'];

export interface PodTally {
  total: number;
  conducted: number;
  upcoming: number;
  last_30d: number;
  last_pod_at: Date | null;
  next_pod_at: Date | null;
}

export interface SalesTally {
  units: number;
  orders: number;
  revenue: number;
  last_sale_at: Date | null;
}

export interface UserTally {
  last_seen_at: Date | null;
  platforms: string[];
  events_30d: number;
  sessions_30d: number;
  last_event_at: Date | null;
  errors_30d: number;
  open_tickets: number;
  tickets_total: number;
  reports_total: number;
  calls_count: number;
  last_contacted_at: Date | null;
}

export const EMPTY_PODS: PodTally = { total: 0, conducted: 0, upcoming: 0, last_30d: 0, last_pod_at: null, next_pod_at: null };
export const EMPTY_SALES: SalesTally = { units: 0, orders: 0, revenue: 0, last_sale_at: null };
export const EMPTY_USER: UserTally = {
  last_seen_at: null,
  platforms: [],
  events_30d: 0,
  sessions_30d: 0,
  last_event_at: null,
  errors_30d: 0,
  open_tickets: 0,
  tickets_total: 0,
  reports_total: 0,
  calls_count: 0,
  last_contacted_at: null,
};

const daysAgo = (now: Date, days: number) => new Date(now.getTime() - days * DAY_MS);
const money = (value: number) => Math.round(value * 100) / 100;

/** A pod that counts: not cancelled and not a test pod. */
const LIVE_POD = { deleted_at: null, is_test: { $ne: true } };

/** The `$group` body every pod tally shares; `_id` is what the pods are grouped by. */
function podGroup(key: string, now: Date) {
  const since = daysAgo(now, RECENT_DAYS);
  const past = { $lte: ['$pod_date_time', now] };
  const future = { $gt: ['$pod_date_time', now] };
  return {
    _id: key,
    total: { $sum: 1 },
    conducted: { $sum: { $cond: [{ $ne: [{ $ifNull: ['$completed_at', null] }, null] }, 1, 0] } },
    upcoming: { $sum: { $cond: [future, 1, 0] } },
    last_30d: { $sum: { $cond: [{ $and: [past, { $gte: ['$pod_date_time', since] }] }, 1, 0] } },
    last_pod_at: { $max: { $cond: [past, '$pod_date_time', null] } },
    next_pod_at: { $min: { $cond: [future, '$pod_date_time', null] } },
  };
}

type PodRow = PodTally & { _id: Types.ObjectId };

/** Pod rows keyed by what they were grouped on, without the key. */
const byId = (rows: PodRow[]): Map<string, PodTally> => new Map(rows.map(({ _id, ...tally }) => [String(_id), tally]));

/** Pods per host account (pod_hosts_id holds User ids). */
export async function podsByHostUser(userIds: Types.ObjectId[], now: Date): Promise<Map<string, PodTally>> {
  if (userIds.length === 0) return new Map();
  const rows = await PodModel.aggregate<PodRow>([
    { $match: { ...LIVE_POD, pod_hosts_id: { $in: userIds } } },
    { $unwind: '$pod_hosts_id' },
    { $match: { pod_hosts_id: { $in: userIds } } },
    { $group: podGroup('$pod_hosts_id', now) },
  ]);
  return byId(rows);
}

/** Pods per venue. */
export async function podsByVenue(venueIds: Types.ObjectId[], now: Date): Promise<Map<string, PodTally>> {
  if (venueIds.length === 0) return new Map();
  const rows = await PodModel.aggregate<PodRow>([
    { $match: { ...LIVE_POD, venue_id: { $in: venueIds } } },
    { $group: podGroup('$venue_id', now) },
  ]);
  return byId(rows);
}

/** Two tallies as one: counts add up, the latest past and the soonest next pod win. */
export function mergePods(a: PodTally, b: PodTally): PodTally {
  const later = (x: Date | null, y: Date | null) => (x && (!y || x > y) ? x : y);
  const sooner = (x: Date | null, y: Date | null) => (x && (!y || x < y) ? x : y);
  return {
    total: a.total + b.total,
    conducted: a.conducted + b.conducted,
    upcoming: a.upcoming + b.upcoming,
    last_30d: a.last_30d + b.last_30d,
    last_pod_at: later(a.last_pod_at, b.last_pod_at),
    next_pod_at: sooner(a.next_pod_at, b.next_pod_at),
  };
}

/**
 * Pods per club admin account: every pod of every club they administer
 * (Club.admin_user_ids), and how many clubs that is.
 */
export async function podsByClubAdmin(
  userIds: Types.ObjectId[],
  now: Date
): Promise<{ pods: Map<string, PodTally>; clubs: Map<string, number> }> {
  if (userIds.length === 0) return { pods: new Map(), clubs: new Map() };
  const clubs = await ClubModel.find({ admin_user_ids: { $in: userIds } })
    .select('_id admin_user_ids')
    .lean<{ _id: Types.ObjectId; admin_user_ids: Types.ObjectId[] }[]>();
  const rows = clubs.length
    ? await PodModel.aggregate<PodRow>([
        { $match: { ...LIVE_POD, club_id: { $in: clubs.map((club) => club._id) } } },
        { $group: podGroup('$club_id', now) },
      ])
    : [];
  const perClub = byId(rows);
  const wanted = new Set(userIds.map(String));
  const pods = new Map<string, PodTally>();
  const counts = new Map<string, number>();
  for (const club of clubs) {
    const tally = perClub.get(String(club._id)) ?? EMPTY_PODS;
    for (const admin of club.admin_user_ids.map(String).filter((id) => wanted.has(id))) {
      pods.set(admin, mergePods(pods.get(admin) ?? EMPTY_PODS, tally));
      counts.set(admin, (counts.get(admin) ?? 0) + 1);
    }
  }
  return { pods, clubs: counts };
}

/** Units, orders and money each Partner Brand sold, with the dashboard's own order exclusions. */
export async function salesByBrand(brandIds: Types.ObjectId[]): Promise<Map<string, SalesTally>> {
  if (brandIds.length === 0) return new Map();
  const mine = { 'line_items.brand_id': { $in: brandIds } };
  const rows = await ProductOrderModel.aggregate<{ _id: Types.ObjectId; units: number; gross: number; orders: Types.ObjectId[]; last: Date | null }>([
    { $match: { ...mine, fulfilment_status: { $nin: EXCLUDED_ORDER_STATUSES } } },
    { $unwind: '$line_items' },
    { $match: mine },
    {
      $group: {
        _id: '$line_items.brand_id',
        units: { $sum: '$line_items.qty' },
        gross: { $sum: '$line_items.gross' },
        orders: { $addToSet: '$_id' },
        last: { $max: '$created_at' },
      },
    },
  ]);
  return new Map(
    rows.map((row) => [String(row._id), { units: row.units, orders: row.orders.length, revenue: money(row.gross), last_sale_at: row.last }])
  );
}

type Counted = { _id: unknown; count: number };

const countBy = <D>(Source: Model<D>, match: Record<string, unknown>, key: string, extra: Record<string, unknown> = {}) =>
  Source.aggregate<Counted>([{ $match: match }, { $group: { _id: key, count: { $sum: 1 }, ...extra } }]);

/** Everything read per partner account: activity, clickstream, logs, issues and calls. */
export async function tallyByUser(userIds: Types.ObjectId[], now: Date): Promise<Map<string, UserTally>> {
  const result = new Map<string, UserTally>();
  if (userIds.length === 0) return result;
  const ids = { $in: userIds };
  const stringIds = { $in: userIds.map(String) };
  const since = daysAgo(now, RECENT_DAYS);
  const [users, events, sessions, errors, tickets, reports, contacts] = await Promise.all([
    UserModel.find({ _id: ids }).select('activity').lean<{ _id: Types.ObjectId; activity?: { last_at?: Date; platforms?: string[] } }[]>(),
    countBy(AppEventModel, { user_id: ids, occurred_at: { $gte: daysAgo(now, EVENT_LOOKBACK_DAYS) } }, '$user_id', {
      recent: { $sum: { $cond: [{ $gte: ['$occurred_at', since] }, 1, 0] } },
      last: { $max: '$occurred_at' },
    }),
    countBy(AppSessionModel, { user_id: ids, started_at: { $gte: since } }, '$user_id'),
    countBy(TelemetryLogModel, { user_id: stringIds, level: 'error', created_at: { $gte: since } }, '$user_id'),
    countBy(TicketModel, { user_id: ids }, '$user_id', { open: { $sum: { $cond: [{ $in: ['$status', OPEN_TICKET_STATUSES] }, 1, 0] } } }),
    countBy(StatusReportModel, { user_id: stringIds }, '$user_id'),
    countBy(UserContactActionModel, { user_id: ids }, '$user_id', {
      calls: { $sum: { $cond: [{ $eq: ['$type', 'CALL'] }, 1, 0] } },
      last: { $max: '$created_at' },
    }),
  ]);
  const entry = (id: unknown): UserTally => {
    const key = String(id);
    const found = result.get(key) ?? { ...EMPTY_USER, platforms: [] };
    result.set(key, found);
    return found;
  };
  for (const user of users) {
    const tally = entry(user._id);
    tally.last_seen_at = user.activity?.last_at ?? null;
    tally.platforms = user.activity?.platforms ?? [];
  }
  for (const row of events as (Counted & { recent: number; last: Date })[]) Object.assign(entry(row._id), { events_30d: row.recent, last_event_at: row.last });
  for (const row of sessions) entry(row._id).sessions_30d = row.count;
  for (const row of errors) entry(row._id).errors_30d = row.count;
  for (const row of tickets as (Counted & { open: number })[]) Object.assign(entry(row._id), { tickets_total: row.count, open_tickets: row.open });
  for (const row of reports) entry(row._id).reports_total = row.count;
  for (const row of contacts as (Counted & { calls: number; last: Date })[]) {
    Object.assign(entry(row._id), { calls_count: row.calls, last_contacted_at: row.last });
  }
  return result;
}

/** Turn a list of ids that may repeat or be missing into distinct ObjectIds. */
export function distinctIds(ids: (Types.ObjectId | null)[]): Types.ObjectId[] {
  const seen = new Map<string, Types.ObjectId>();
  for (const id of ids) if (id && Types.ObjectId.isValid(String(id))) seen.set(String(id), id);
  return [...seen.values()];
}
