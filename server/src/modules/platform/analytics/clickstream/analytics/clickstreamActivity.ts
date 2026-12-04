import { AppEventModel, type IAppEvent } from '../../appEvent.model';
import { scopePeriod } from '../../product/product.filter';
import { registeredEvent } from '../clickstream.registry';
import { clickstreamEventMatch, pageOf, type ClickstreamScope } from './clickstreamFilter';

/**
 * Activity Explorer: events as they were stored, a page at a time — for one
 * person, one session, one screen or everybody — plus the live tail and the
 * hour-by-hour shape of global activity. Aggregation runs in the database; a
 * page never holds more than 100 rows.
 */

type EventDoc = Pick<
  IAppEvent,
  '_id' | 'user_id' | 'device_id' | 'event_name' | 'session_id' | 'platform' | 'app_version' | 'screen_name' | 'previous_screen' |
  'element_id' | 'element_type' | 'target_label' | 'duration_ms' | 'occurred_at' | 'micro' | 'metadata'
>;

const FIELDS = 'user_id device_id event_name session_id platform app_version screen_name previous_screen element_id element_type target_label duration_ms occurred_at micro metadata';

const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const text = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);

export function toClickstreamEvent(doc: EventDoc) {
  const micro = (doc.micro ?? {}) as Record<string, unknown>;
  const entry = registeredEvent(doc.event_name);
  return {
    id: String(doc._id),
    event_name: doc.event_name,
    category: entry.category,
    occurred_at: doc.occurred_at.toISOString(),
    user_id: doc.user_id ? String(doc.user_id) : null,
    session_id: doc.session_id,
    platform: doc.platform,
    app_version: doc.app_version,
    screen_name: doc.screen_name,
    previous_screen: doc.previous_screen,
    component_id: doc.element_id,
    component_type: doc.element_type,
    label: doc.target_label,
    duration_ms: doc.duration_ms,
    x: num(micro.x),
    y: num(micro.y),
    scroll_depth: num(micro.scroll_depth),
    visibility_pct: num(micro.visibility_pct),
    entity_type: text(micro.entity_type),
    entity_id: text(micro.entity_id),
    list_position: num(micro.list_position),
    campaign_id: text(micro.campaign_id),
    action_status: text(micro.action_status),
    error_code: text(micro.error_code),
    sequence: num(micro.sequence),
    properties_json: JSON.stringify(doc.metadata ?? {}),
  };
}

export async function queryEvents(scope: ClickstreamScope, page?: number | null, pageSize?: number | null, newestFirst = true) {
  const { size, index, skip } = pageOf(page, pageSize);
  const match = clickstreamEventMatch(scope);
  const [rows, total] = await Promise.all([
    AppEventModel.find(match).sort({ occurred_at: newestFirst ? -1 : 1 }).skip(skip).limit(size).select(FIELDS).lean<EventDoc[]>(),
    AppEventModel.countDocuments(match),
  ]);
  return { period: scopePeriod(scope.product), page: index, page_size: size, total, events: rows.map(toClickstreamEvent) };
}

/** The newest events of the last few minutes — the live stream, polled. */
export async function liveActivity(scope: ClickstreamScope, minutes = 5, limit = 100) {
  const since = new Date(Date.now() - Math.min(Math.max(minutes, 1), 60) * 60_000);
  const match = clickstreamEventMatch(scope, since, new Date());
  const rows = await AppEventModel.find(match).sort({ occurred_at: -1 }).limit(Math.min(Math.max(limit, 1), 200)).select(FIELDS).lean<EventDoc[]>();
  const [active] = await AppEventModel.aggregate<{ n: number }>([{ $match: match }, { $group: { _id: '$session_id' } }, { $count: 'n' }]);
  return { since: since.toISOString(), active_sessions: active?.n ?? 0, events: rows.map(toClickstreamEvent) };
}

/** A count per category, per hour (or per day for periods over a week) — how activity is shaped across the platform. */
export async function globalActivity(scope: ClickstreamScope) {
  const match = clickstreamEventMatch(scope);
  const hourly = scope.product.window.to.getTime() - scope.product.window.from.getTime() <= 7 * 24 * 3_600_000;
  const unit = hourly ? 'hour' : 'day';
  const rows = await AppEventModel.aggregate<{ _id: { bucket: Date; name: string }; count: number }>([
    { $match: match },
    { $group: { _id: { bucket: { $dateTrunc: { date: '$occurred_at', unit } }, name: '$event_name' }, count: { $sum: 1 } } },
  ]).allowDiskUse(true);
  const buckets = new Map<string, Record<string, number>>();
  for (const row of rows) {
    const key = row._id.bucket.toISOString();
    const category = registeredEvent(row._id.name).category;
    const bucket = buckets.get(key) ?? {};
    bucket[category] = (bucket[category] ?? 0) + row.count;
    buckets.set(key, bucket);
  }
  return {
    period: scopePeriod(scope.product),
    granularity: unit.toUpperCase(),
    buckets: [...buckets.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([bucket, counts]) => ({
        bucket,
        total: Object.values(counts).reduce((sum, count) => sum + count, 0),
        by_category: Object.entries(counts).map(([key, count]) => ({ key, count })),
      })),
  };
}

/**
 * One person's activity: what they did in the period, summarised (sessions,
 * screens, components, searches, frustration) with the newest events first.
 * The caller writes the data-access audit row.
 */
export async function userActivity(scope: ClickstreamScope, limit = 100) {
  const match = clickstreamEventMatch(scope);
  const [summary] = await AppEventModel.aggregate<{ events: number; sessions: string[]; first: Date; last: Date }>([
    { $match: match },
    { $group: { _id: null, events: { $sum: 1 }, sessions: { $addToSet: '$session_id' }, first: { $min: '$occurred_at' }, last: { $max: '$occurred_at' } } },
  ]);
  const byName = await AppEventModel.aggregate<{ _id: string; count: number }>([
    { $match: match },
    { $group: { _id: '$event_name', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 30 },
  ]);
  const recent = await AppEventModel.find(match).sort({ occurred_at: -1 }).limit(Math.min(Math.max(limit, 1), 300)).select(FIELDS).lean<EventDoc[]>();
  return {
    period: scopePeriod(scope.product),
    total_events: summary?.events ?? 0,
    sessions: summary?.sessions.length ?? 0,
    first_at: summary?.first?.toISOString() ?? null,
    last_at: summary?.last?.toISOString() ?? null,
    by_event: byName.map((row) => ({ key: row._id, count: row.count })),
    events: recent.map(toClickstreamEvent),
  };
}
