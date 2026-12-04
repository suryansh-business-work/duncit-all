import type { PipelineStage } from 'mongoose';
import { OpenWaAuditModel, OpenWaEventModel } from './openwa.model';

/**
 * How the gateway tools are used: calls a day by outcome, the tools used most, portal against AI
 * clients, refusals by reason, sends per account, and the events received. All from Duncit's own audit
 * log and event store, so it reads nothing from WhatsApp.
 */

export const ANALYTICS_DAYS = { min: 1, max: 90, fallback: 30 } as const;
const TOP = 20;

export interface KeyCount {
  key: string;
  count: number;
}

export interface DayCalls {
  day: string;
  ok: number;
  refused: number;
  failed: number;
}

interface Grouped {
  _id: string | null;
  count: number;
}

const grouped = (rows: Grouped[]): KeyCount[] => rows.map((row) => ({ key: row._id ?? '—', count: row.count }));

/** The most frequent values of one field among the matching rows. */
const topOf = (field: string, match: Record<string, unknown>): PipelineStage[] => [
  { $match: match },
  { $group: { _id: `$${field}`, count: { $sum: 1 } } },
  { $sort: { count: -1, _id: 1 } },
  { $limit: TOP },
];

const auditTop = (field: string, match: Record<string, unknown>) => OpenWaAuditModel.aggregate<Grouped>(topOf(field, match)).then(grouped);

async function callsByDay(match: Record<string, unknown>): Promise<DayCalls[]> {
  const rows = await OpenWaAuditModel.aggregate<{ _id: { day: string; outcome: string }; count: number }>([
    { $match: match },
    { $group: { _id: { day: { $dateToString: { format: '%Y-%m-%d', date: '$at', timezone: 'UTC' } }, outcome: '$outcome' }, count: { $sum: 1 } } },
  ]);
  const days = new Map<string, DayCalls>();
  for (const row of rows) {
    const day = days.get(row._id.day) ?? { day: row._id.day, ok: 0, refused: 0, failed: 0 };
    if (row._id.outcome === 'OK') day.ok += row.count;
    else if (row._id.outcome === 'REFUSED') day.refused += row.count;
    else day.failed += row.count;
    days.set(row._id.day, day);
  }
  return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export async function openWaAnalytics(rawDays: number | null | undefined, now = new Date()) {
  const days = Math.min(ANALYTICS_DAYS.max, Math.max(ANALYTICS_DAYS.min, Math.trunc(rawDays ?? ANALYTICS_DAYS.fallback)));
  const since = new Date(now.getTime() - days * 86_400_000);
  const calls = { at: { $gte: since } };
  const events = { received_at: { $gte: since } };
  const [total, byDay, byTool, byVia, byCode, sends, byEvent, eventTotal] = await Promise.all([
    OpenWaAuditModel.countDocuments(calls),
    callsByDay(calls),
    auditTop('op', calls),
    auditTop('via', calls),
    auditTop('code', { ...calls, outcome: { $ne: 'OK' } }),
    auditTop('account_id', { ...calls, is_send: true, outcome: 'OK' }),
    OpenWaEventModel.aggregate<Grouped>(topOf('event', events)).then(grouped),
    OpenWaEventModel.countDocuments(events),
  ]);
  return {
    days,
    since: since.toISOString(),
    timezone: 'UTC',
    calls: total,
    calls_by_day: byDay,
    top_capabilities: byTool,
    by_via: byVia,
    refusals_by_code: byCode,
    sends_by_account: sends,
    events: eventTotal,
    events_by_type: byEvent,
  };
}
