import { Types } from 'mongoose';
import { AppEventModel } from '../../appEvent.model';
import { AppSessionModel } from '../../appSession.model';
import { elementKeyExpr } from '../../product/product.elements';
import { scopePeriod, sessionMatch } from '../../product/product.filter';
import { outcomeOccurrences } from '../../product/product.outcomes';
import { clickstreamEventMatch, identityExpr, namesOfCategory, type ClickstreamScope } from './clickstreamFilter';

/**
 * Clickstream › Overview: the period in a dozen numbers. Every figure is read
 * from what was stored — events, sessions, and for conversion the server's own
 * records of a pod joined or a payment made (never a client click).
 */

const TOP = 10;

export interface Count {
  key: string;
  count: number;
}

async function countBy(match: Record<string, unknown>, keyExpr: unknown, limit = TOP): Promise<Count[]> {
  const rows = await AppEventModel.aggregate<{ _id: string; count: number }>([
    { $match: match },
    { $group: { _id: keyExpr, count: { $sum: 1 } } },
    { $match: { _id: { $nin: ['', null] } } },
    { $sort: { count: -1 } },
    { $limit: limit },
  ]).allowDiskUse(true);
  return rows.map((row) => ({ key: String(row._id), count: row.count }));
}

/** Distinct values of an expression, counted in the database — never gathered into one document. */
export async function distinctCount(match: Record<string, unknown>, keyExpr: unknown): Promise<number> {
  const [row] = await AppEventModel.aggregate<{ n: number }>([
    { $match: match },
    { $group: { _id: keyExpr } },
    { $match: { _id: { $ne: null } } },
    { $count: 'n' },
  ]).allowDiskUse(true);
  return row?.n ?? 0;
}

async function sessionFigures(scope: ClickstreamScope) {
  const [row] = await AppSessionModel.aggregate<{ sessions: number; avg: number; bounced: number }>([
    { $match: sessionMatch(scope.product) },
    {
      $group: {
        _id: null,
        sessions: { $sum: 1 },
        avg: { $avg: '$duration_ms' },
        bounced: { $sum: { $cond: [{ $lte: ['$screen_views', 1] }, 1, 0] } },
      },
    },
  ]);
  return { sessions: row?.sessions ?? 0, avgDurationMs: Math.round(row?.avg ?? 0), bounced: row?.bounced ?? 0 };
}

/** Members active in the period who joined a pod or paid in it, out of members active in it. */
async function conversion(scope: ClickstreamScope, match: Record<string, unknown>) {
  const members = await distinctCount({ ...match, user_id: { $ne: null } }, '$user_id');
  if (members === 0) return { converted: 0, rate: 0 };
  const range = { from: scope.product.window.from, to: scope.product.window.to };
  const [joined, paid] = await Promise.all([outcomeOccurrences('POD_JOINED', range), outcomeOccurrences('PAYMENT_SUCCEEDED', range)]);
  const outcomeUsers = [...new Set([...joined, ...paid].map((row) => row.user))].filter((id) => Types.ObjectId.isValid(id));
  if (outcomeUsers.length === 0) return { converted: 0, rate: 0 };
  const active = await AppEventModel.distinct('user_id', { ...match, user_id: { $in: outcomeUsers.map((id) => new Types.ObjectId(id)) } });
  return { converted: active.length, rate: active.length / members };
}

export async function clickstreamOverview(scope: ClickstreamScope) {
  const match = clickstreamEventMatch(scope);
  const [events, active, sessions, platforms, screens, components, frustration] = await Promise.all([
    AppEventModel.countDocuments(match),
    distinctCount(match, identityExpr),
    sessionFigures(scope),
    countBy(match, '$platform', 10),
    countBy({ ...match, event_name: 'screen_view' }, '$screen_name'),
    countBy({ ...match, event_name: 'element_click' }, elementKeyExpr),
    AppEventModel.countDocuments({ ...match, event_name: { $in: namesOfCategory('FRUSTRATION') } }),
  ]);
  const converted = await conversion(scope, match);
  return {
    period: scopePeriod(scope.product),
    total_events: events,
    active_users: active,
    total_sessions: sessions.sessions,
    avg_session_duration_ms: sessions.avgDurationMs,
    platform_distribution: platforms,
    top_screens: screens,
    top_components: components,
    converted_members: converted.converted,
    conversion_rate: converted.rate,
    /** Sessions that never got past their first screen. */
    drop_off_rate: sessions.sessions > 0 ? sessions.bounced / sessions.sessions : 0,
    frustration_events: frustration,
  };
}
