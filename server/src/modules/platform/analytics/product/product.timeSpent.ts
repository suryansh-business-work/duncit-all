import { Types, type PipelineStage } from 'mongoose';
import { GraphQLError } from 'graphql';
import { escapedSearchRegex, runTableAggregate, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { UserModel } from '@modules/access/user/user.model';
import { getAppTimeZone } from '@utils/app-time';
import { AppSessionModel } from '../appSession.model';
import { dayKeyExpr, dayKeyIn, inRange } from '../entity/window';
import { userNames } from '../entity/lookups';
import type { ProductScope } from './product.filter';
import {
  DAILY_BANDS,
  OPEN_BAND_KEY,
  memberAppTime,
  timeSpentOverview,
  type MemberDayRow,
  type OverviewFacts,
} from './product.timeSpent.calc';

/**
 * Time spent in the Duncit app, read from the session rollup (AppSession):
 * one member's card, every member over a period, and the members ranked.
 *
 * Only signed-in members on the Duncit app count — iOS, Android, its web build
 * and mWeb. Visitors who never signed in, and the CRM app (employees), are left
 * out. A session's time is its foreground time; sessions rolled up before that
 * was counted fall back to their span (first event to last).
 */

/** The Duncit app's platforms. The CRM app reports crm_android / crm_ios and is not "the Duncit app". */
export const MEMBER_APP_PLATFORMS: readonly string[] = ['ios', 'android', 'web', 'mweb'];

/** A session's time: foreground where it was counted, its span on older sessions. */
const SESSION_TIME = { $ifNull: ['$foreground_ms', { $ifNull: ['$duration_ms', 0] }] };

const badUser = () => new GraphQLError('That is not a member id.', { extensions: { code: 'BAD_USER_INPUT' } });

/** A member's sessions on every calendar day they used the app, per platform. */
export async function memberDayRows(userId: Types.ObjectId, zone: string): Promise<MemberDayRow[]> {
  const rows = await AppSessionModel.aggregate<{ _id: { day: string; platform: string }; ms: number; sessions: number }>([
    { $match: { user_id: userId, platform: { $in: MEMBER_APP_PLATFORMS } } },
    {
      $group: {
        _id: { day: dayKeyExpr('started_at', zone), platform: '$platform' },
        ms: { $sum: SESSION_TIME },
        sessions: { $sum: 1 },
      },
    },
  ]);
  return rows.map((row) => ({ day: row._id.day, platform: row._id.platform, ms: row.ms, sessions: row.sessions }));
}

/** One member's time in the app: today, the last 7 and 30 days, this month, lifetime, and the bars behind them. */
export async function userAppTime(userId: string, now = new Date()) {
  if (!Types.ObjectId.isValid(userId)) throw badUser();
  const zone = getAppTimeZone();
  const rows = await memberDayRows(new Types.ObjectId(userId), zone);
  return { user_id: userId, ...memberAppTime(rows, dayKeyIn(now, zone)) };
}

/** Signed-in Duncit app sessions that began in the period, narrowed to the scope's platform and version. */
export function memberSessionMatch(scope: ProductScope): Record<string, unknown> {
  const platforms = MEMBER_APP_PLATFORMS.filter((platform) => !scope.platform || platform === scope.platform);
  return {
    started_at: inRange(scope.window.from, scope.window.to),
    user_id: { $ne: null },
    platform: { $in: platforms },
    ...(scope.appVersion ? { app_version: scope.appVersion } : {}),
  };
}

/** Each member's time on each calendar day of the period — the unit every average is taken over. */
const memberDays = (scope: ProductScope, only?: readonly Types.ObjectId[]): PipelineStage[] => [
  { $match: { ...memberSessionMatch(scope), ...(only ? { user_id: { $in: only } } : {}) } },
  {
    $group: {
      _id: { u: '$user_id', day: dayKeyExpr('started_at', scope.window.zone) },
      ms: { $sum: SESSION_TIME },
      sessions: { $sum: 1 },
      last: { $max: '$ended_at' },
    },
  },
];

/** The band a member-day falls in, as a Mongo expression mirroring `bandOf`: the first band whose bound it is under. */
const bandExpr = DAILY_BANDS.slice(0, -1).reduceRight<unknown>(
  (otherwise, band) => ({ $cond: [{ $lt: ['$ms', band.below] }, band.key, otherwise] }),
  OPEN_BAND_KEY
);

interface OverviewRow {
  totals: Array<{ ms: number; sessions: number }>;
  users: Array<{ count: number }>;
  months: Array<{ count: number }>;
  days: Array<{ _id: string; ms: number; user_days: number }>;
  bands: Array<{ _id: string; count: number }>;
}

/** Analytics > Product > Time Spent: every member's time in the period, read over member-days. */
export async function timeSpent(scope: ProductScope) {
  const [[row], platforms] = await Promise.all([
    AppSessionModel.aggregate<OverviewRow>([
      ...memberDays(scope),
      {
        $facet: {
          totals: [{ $group: { _id: null, ms: { $sum: '$ms' }, sessions: { $sum: '$sessions' } } }],
          users: [{ $group: { _id: '$_id.u' } }, { $count: 'count' }],
          months: [{ $group: { _id: { u: '$_id.u', m: { $substrBytes: ['$_id.day', 0, 7] } } } }, { $count: 'count' }],
          days: [{ $group: { _id: '$_id.day', ms: { $sum: '$ms' }, user_days: { $sum: 1 } } }],
          bands: [{ $group: { _id: bandExpr, count: { $sum: 1 } } }],
        },
      },
    ]).allowDiskUse(true),
    AppSessionModel.aggregate<{ _id: string; ms: number }>([
      { $match: memberSessionMatch(scope) },
      { $group: { _id: '$platform', ms: { $sum: SESSION_TIME } } },
    ]),
  ]);
  const facts: OverviewFacts = {
    total_ms: row.totals[0]?.ms ?? 0,
    sessions: row.totals[0]?.sessions ?? 0,
    active_users: row.users[0]?.count ?? 0,
    user_months: row.months[0]?.count ?? 0,
    days: row.days.map((day) => ({ day: day._id, ms: day.ms, user_days: day.user_days })),
    bands: row.bands.map((band) => ({ key: band._id, count: band.count })),
    platforms: platforms.map((platform) => ({ platform: platform._id, ms: platform.ms })),
  };
  return {
    from: scope.window.from.toISOString(),
    to: scope.window.to.toISOString(),
    granularity: scope.window.granularity,
    ...timeSpentOverview(facts, scope.window),
  };
}

const MEMBER_TABLE: TableEntityConfig = {
  searchFields: [],
  sortFields: {
    total_time_ms: 'total_time_ms',
    active_days: 'active_days',
    sessions: 'sessions',
    avg_daily_ms: 'avg_daily_ms',
    avg_session_ms: 'avg_session_ms',
    last_seen_at: 'last_seen_at',
  },
  filterFields: {
    total_time_ms: { type: 'number' },
    active_days: { type: 'number' },
    sessions: { type: 'number' },
    avg_daily_ms: { type: 'number' },
    last_seen_at: { type: 'date' },
  },
  defaultSort: { total_time_ms: -1 },
};

interface MemberTotalsRow {
  user_id: Types.ObjectId;
  total_time_ms: number;
  active_days: number;
  sessions: number;
  avg_daily_ms: number;
  avg_session_ms: number;
  last_seen_at: Date;
}

const rounded = (total: string, count: string) => ({ $round: [{ $divide: [total, { $max: [count, 1] }] }, 0] });

/** At most this many members match a name search — a search that wide is not looking for anyone in particular. */
const SEARCH_LIMIT = 500;

/** The members whose name or email matches the table's search; undefined when there is no search. */
async function searchedMembers(search: string | null | undefined): Promise<Types.ObjectId[] | undefined> {
  const term = search?.trim();
  if (!term) return undefined;
  const rx = escapedSearchRegex(term);
  const users = await UserModel.find({ $or: [{ 'profile.first_name': rx }, { 'profile.last_name': rx }, { 'auth.email': rx }] })
    .select('_id')
    .limit(SEARCH_LIMIT)
    .lean<Array<{ _id: Types.ObjectId }>>();
  return users.map((user) => user._id);
}

/** Analytics > Product > Time Spent's table: every member who used the app in the period, most time first. */
export async function timeSpentUsersTable(scope: ProductScope, query: TableQueryInput | null | undefined) {
  const only = await searchedMembers(query?.search);
  const page = await runTableAggregate<MemberTotalsRow>(
    AppSessionModel,
    [
      ...memberDays(scope, only),
      {
        $group: {
          _id: '$_id.u',
          total_time_ms: { $sum: '$ms' },
          active_days: { $sum: 1 },
          sessions: { $sum: '$sessions' },
          last_seen_at: { $max: '$last' },
        },
      },
      {
        $project: {
          _id: 0,
          user_id: '$_id',
          total_time_ms: 1,
          active_days: 1,
          sessions: 1,
          last_seen_at: 1,
          avg_daily_ms: rounded('$total_time_ms', '$active_days'),
          avg_session_ms: rounded('$total_time_ms', '$sessions'),
        },
      },
    ],
    query,
    MEMBER_TABLE
  );
  const names = await userNames(page.docs.map((doc) => doc.user_id.toHexString()));
  return {
    rows: page.docs.map((doc) => ({
      user_id: doc.user_id.toHexString(),
      user_name: names.get(doc.user_id.toHexString()) ?? null,
      total_time_ms: doc.total_time_ms,
      active_days: doc.active_days,
      sessions: doc.sessions,
      avg_daily_ms: doc.avg_daily_ms,
      avg_session_ms: doc.avg_session_ms,
      last_seen_at: doc.last_seen_at.toISOString(),
    })),
    total: page.total,
    page: page.page,
    page_size: page.page_size,
  };
}
