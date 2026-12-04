import { Types } from 'mongoose';
import { AppEventModel } from '../../appEvent.model';
import { AppSessionModel } from '../../appSession.model';
import { scopePeriod, sessionMatch } from '../../product/product.filter';
import { outcomeOccurrences } from '../../product/product.outcomes';
import { clickstreamEventMatch, identityExpr, namesOfCategory, type ClickstreamScope } from './clickstreamFilter';

/**
 * Comparisons and attribution: the same measures side by side for each
 * platform, for this period against the one before it, and per campaign —
 * where conversions are the server's records of pods joined and payments made
 * by people who arrived through the campaign.
 */

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

interface Measures {
  events: number;
  users: number;
  sessions: number;
  avg_session_ms: number;
  screens_per_session: number;
  frustration_per_session: number;
}

async function measuresBy(scope: ClickstreamScope, from?: Date, to?: Date): Promise<Map<string, Measures>> {
  const match = clickstreamEventMatch(scope, from, to);
  const frustration = namesOfCategory('FRUSTRATION');
  const [events, sessions] = await Promise.all([
    AppEventModel.aggregate<{ _id: string; events: number; users: number; frustration: number }>([
      { $match: match },
      { $group: { _id: { platform: '$platform', who: identityExpr }, events: { $sum: 1 }, frustration: { $sum: { $cond: [{ $in: ['$event_name', frustration] }, 1, 0] } } } },
      { $group: { _id: '$_id.platform', events: { $sum: '$events' }, users: { $sum: 1 }, frustration: { $sum: '$frustration' } } },
    ]).allowDiskUse(true),
    AppSessionModel.aggregate<{ _id: string; sessions: number; avg: number; screens: number }>([
      { $match: sessionMatch(scope.product, from, to) },
      { $group: { _id: '$platform', sessions: { $sum: 1 }, avg: { $avg: '$duration_ms' }, screens: { $avg: '$screen_views' } } },
    ]),
  ]);
  const out = new Map<string, Measures>();
  for (const row of events) {
    const session = sessions.find((item) => item._id === row._id);
    out.set(row._id || 'unknown', {
      events: row.events,
      users: row.users,
      sessions: session?.sessions ?? 0,
      avg_session_ms: Math.round(session?.avg ?? 0),
      screens_per_session: Math.round((session?.screens ?? 0) * 10) / 10,
      frustration_per_session: ratio(row.frustration, session?.sessions ?? 0),
    });
  }
  return out;
}

export async function comparePlatforms(scope: ClickstreamScope) {
  const byPlatform = await measuresBy(scope);
  return { period: scopePeriod(scope.product), platforms: [...byPlatform.entries()].map(([platform, measures]) => ({ platform, ...measures })) };
}

const total = (map: Map<string, Measures>) =>
  [...map.values()].reduce(
    (sum, row) => ({ events: sum.events + row.events, users: sum.users + row.users, sessions: sum.sessions + row.sessions }),
    { events: 0, users: 0, sessions: 0 }
  );

/** This period against the one of the same length just before it. */
export async function comparePeriods(scope: ClickstreamScope) {
  const { from, to } = scope.product.window;
  const length = to.getTime() - from.getTime();
  const previousFrom = new Date(from.getTime() - length);
  const [current, previous] = await Promise.all([measuresBy(scope), measuresBy(scope, previousFrom, from)]);
  const now = total(current);
  const before = total(previous);
  const change = (a: number, b: number) => (b > 0 ? (a - b) / b : null);
  return {
    period: scopePeriod(scope.product),
    previous_from: previousFrom.toISOString(),
    previous_to: from.toISOString(),
    metrics: (['events', 'users', 'sessions'] as const).map((key) => ({ key, current: now[key], previous: before[key], change: change(now[key], before[key]) })),
  };
}

/** Sessions by the campaign (or UTM source) they arrived through, and the conversions their people made. */
export async function campaignAttribution(scope: ClickstreamScope) {
  const match = {
    ...clickstreamEventMatch(scope),
    $or: [{ 'micro.campaign_id': { $exists: true } }, { 'micro.utm_source': { $exists: true } }, { 'micro.utm_campaign': { $exists: true } }],
  };
  const rows = await AppEventModel.aggregate<{ _id: { campaign: string; source: string }; sessions: number; users: (Types.ObjectId | null)[] }>([
    { $match: match },
    // One row per session first, so no array grows with the campaign's traffic.
    {
      $group: {
        _id: {
          campaign: { $ifNull: ['$micro.campaign_id', { $ifNull: ['$micro.utm_campaign', ''] }] },
          source: { $ifNull: ['$micro.utm_source', ''] },
          session: '$session_id',
        },
        user: { $max: '$user_id' },
      },
    },
    { $group: { _id: { campaign: '$_id.campaign', source: '$_id.source' }, sessions: { $sum: 1 }, users: { $addToSet: '$user' } } },
    { $project: { sessions: 1, users: { $slice: ['$users', 5_000] } } },
    { $sort: { sessions: -1 } },
    { $limit: 200 },
  ]).allowDiskUse(true);
  const range = { from: scope.product.window.from, to: scope.product.window.to };
  const results = await Promise.all(
    rows.map(async (row) => {
      const ids = row.users.filter((id): id is Types.ObjectId => id !== null);
      const outcomes = ids.length ? await outcomeOccurrences('POD_JOINED', range, ids) : [];
      const converted = new Set(outcomes.map((item) => item.user)).size;
      return { campaign: row._id.campaign, source: row._id.source, sessions: row.sessions, members: ids.length, converted, conversion_rate: ratio(converted, ids.length) };
    })
  );
  return { period: scopePeriod(scope.product), basis: 'Pods joined on the server by members who arrived through the campaign', campaigns: results.sort((a, b) => b.sessions - a.sessions) };
}
