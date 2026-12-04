import type { Model, PipelineStage } from 'mongoose';
import { WaLeadMessageModel } from '@modules/crm/whatsapp/whatsapp.model.ops';
import { WaCampaignRecipientModel } from '@modules/crm/marketing/waCampaignRecipient.model';
import { getAppTimeZone } from '@utils/app-time';
import { WaCommunicationModel } from './waCommunication.model';
import { WaGroupActionModel, WA_GROUP_ACTIONS } from './waGroupAction.model';
import { WaMessageLogModel } from './waMessageLog.model';

/**
 * Every WhatsApp message Duncit sent, whichever log holds it, counted the same
 * way: the one place that answers "how much went out, through which provider,
 * from where, and how much of it failed".
 *
 * Four logs are read as they are, nothing is copied:
 *  - wa_communications: club automation, CRM group posts, MCP, tests (OpenWA)
 *  - CRM chats and broadcasts over OpenWA (WaLeadMessage, outgoing only)
 *  - AiSensy automatic scenarios (WaMessageLog)
 *  - AiSensy marketing campaigns (campaign recipients)
 * A status is put into one of: sent, delivered, read, failed, skipped, pending.
 * Delivered and read are counted only where the provider reported them.
 */

export const OUTCOMES = ['SENT', 'DELIVERED', 'READ', 'FAILED', 'SKIPPED', 'PENDING'] as const;
export type Outcome = (typeof OUTCOMES)[number];

const OUTCOME_OF: Readonly<Record<string, Outcome>> = {
  SENT: 'SENT',
  DELIVERED: 'DELIVERED',
  READ: 'READ',
  FAILED: 'FAILED',
  SKIPPED: 'SKIPPED',
  SUPPRESSED: 'SKIPPED',
  SENDING: 'PENDING',
  QUEUED: 'PENDING',
  BATCHED: 'PENDING',
  PENDING: 'PENDING',
};

export const outcomeOf = (status: string): Outcome => OUTCOME_OF[status] ?? 'PENDING';

export interface Range {
  from: Date;
  to: Date;
}

const DAY_MS = 86_400_000;
const MAX_DAYS = 366;

/** The window asked for, or the last 30 days; never longer than a year, never upside down. */
export function rangeOf(from?: string | null, to?: string | null, now = new Date()): Range {
  const end = to && !Number.isNaN(Date.parse(to)) ? new Date(to) : now;
  const start = from && !Number.isNaN(Date.parse(from)) ? new Date(from) : new Date(end.getTime() - 30 * DAY_MS);
  const earliest = new Date(end.getTime() - MAX_DAYS * DAY_MS);
  const clamped = new Date(Math.min(Math.max(start.getTime(), earliest.getTime()), end.getTime()));
  return { from: clamped, to: end };
}

interface SourceSpec {
  /** Where the message came from, as the console names it. */
  channel: string;
  provider: 'OPENWA' | 'AISENSY';
  /** Every model aggregates the same way, whatever its document. */
  model: Pick<Model<unknown>, 'aggregate'>;
  dateField: string;
  match: Record<string, unknown>;
  /** A field to split one log into several channels, mapped value → channel. */
  channelField?: { field: string; values: Record<string, string>; otherwise: string };
  costField?: string;
  reasonField?: string;
  recipientField?: string;
}

const SOURCES: readonly SourceSpec[] = [
  {
    channel: 'UNIFIED',
    provider: 'OPENWA',
    model: WaCommunicationModel,
    dateField: 'created_at',
    match: {},
    channelField: { field: 'trigger', values: { CRM_GROUP_POST: 'CRM_GROUP', TEST: 'TEST' }, otherwise: 'CLUB_AUTOMATION' },
    costField: 'actual_cost',
    reasonField: 'error',
    recipientField: 'recipient_kind',
  },
  {
    channel: 'CRM_CHAT',
    provider: 'OPENWA',
    model: WaLeadMessageModel,
    dateField: 'sent_at',
    match: { direction: 'OUT' },
    channelField: { field: 'broadcast_id', values: {}, otherwise: 'CRM_CHAT' },
    reasonField: 'error',
  },
  { channel: 'AISENSY_SCENARIO', provider: 'AISENSY', model: WaMessageLogModel, dateField: 'created_at', match: {}, costField: 'msg_rate', reasonField: 'reason' },
  { channel: 'AISENSY_CAMPAIGN', provider: 'AISENSY', model: WaCampaignRecipientModel, dateField: 'created_at', match: {}, costField: 'cost', reasonField: 'reason_code' },
];

export interface Bucket {
  provider: string;
  channel: string;
  recipient: string;
  outcome: Outcome;
  count: number;
  cost: number;
}

/** One log, grouped by status (and channel field), within the window. */
async function bucketsOf(spec: SourceSpec, range: Range): Promise<Bucket[]> {
  const pipeline: PipelineStage[] = [
    { $match: { ...spec.match, [spec.dateField]: { $gte: range.from, $lte: range.to } } },
    {
      $group: {
        _id: { status: '$status', split: spec.channelField ? `$${spec.channelField.field}` : null, recipient: spec.recipientField ? `$${spec.recipientField}` : null, provider: spec.channel === 'UNIFIED' ? '$provider' : null },
        count: { $sum: 1 },
        cost: { $sum: spec.costField ? { $ifNull: [`$${spec.costField}`, 0] } : 0 },
      },
    },
  ];
  const rows = await spec.model.aggregate<{ _id: { status: string; split: unknown; recipient: string | null; provider: string | null }; count: number; cost: number }>(pipeline);
  return rows.map(({ _id, count, cost }) => ({
    provider: _id.provider ?? spec.provider,
    channel: channelOf(spec, _id.split),
    recipient: _id.recipient ?? 'INDIVIDUAL',
    outcome: outcomeOf(_id.status),
    count,
    cost,
  }));
}

function channelOf(spec: SourceSpec, split: unknown): string {
  if (!spec.channelField) return spec.channel;
  if (spec.channel === 'CRM_CHAT') return split ? 'CRM_BROADCAST' : 'CRM_CHAT';
  return spec.channelField.values[String(split)] ?? spec.channelField.otherwise;
}

/** Sent messages a day per provider, in the admin's time zone. */
async function dailyOf(spec: SourceSpec, range: Range): Promise<{ day: string; provider: string; count: number }[]> {
  const rows = await spec.model.aggregate<{ _id: { day: string; provider: string | null }; count: number }>([
    { $match: { ...spec.match, [spec.dateField]: { $gte: range.from, $lte: range.to }, status: { $in: ['SENT', 'DELIVERED', 'READ'] } } },
    { $group: { _id: { day: { $dateToString: { format: '%Y-%m-%d', date: `$${spec.dateField}`, timezone: getAppTimeZone() } }, provider: spec.channel === 'UNIFIED' ? '$provider' : null }, count: { $sum: 1 } } },
  ]);
  return rows.map(({ _id, count }) => ({ day: _id.day, provider: _id.provider ?? spec.provider, count }));
}

/** The commonest reasons a message did not go out. */
async function reasonsOf(spec: SourceSpec, range: Range): Promise<{ reason: string; provider: string; count: number }[]> {
  if (!spec.reasonField) return [];
  const field = `$${spec.reasonField}`;
  const rows = await spec.model.aggregate<{ _id: string; count: number }>([
    { $match: { ...spec.match, [spec.dateField]: { $gte: range.from, $lte: range.to }, status: { $in: ['FAILED', 'SKIPPED', 'SUPPRESSED'] }, [spec.reasonField]: { $nin: ['', null] } } },
    { $group: { _id: { $substrCP: [field, 0, 120] }, count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $limit: 10 },
  ]);
  return rows.map(({ _id, count }) => ({ reason: _id, provider: spec.provider, count }));
}

interface Tally {
  total: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  skipped: number;
  pending: number;
}

const blankTally = (): Tally => ({ total: 0, sent: 0, delivered: 0, read: 0, failed: 0, skipped: 0, pending: 0 });

/** Delivered and read are also sent: a message that was read was sent. */
function add(tally: Tally, bucket: Pick<Bucket, 'outcome' | 'count'>): Tally {
  tally.total += bucket.count;
  if (bucket.outcome === 'FAILED') tally.failed += bucket.count;
  else if (bucket.outcome === 'SKIPPED') tally.skipped += bucket.count;
  else if (bucket.outcome === 'PENDING') tally.pending += bucket.count;
  else tally.sent += bucket.count;
  if (bucket.outcome === 'DELIVERED') tally.delivered += bucket.count;
  if (bucket.outcome === 'READ') tally.read += bucket.count;
  return tally;
}

function tallyBy(buckets: readonly Bucket[], key: (bucket: Bucket) => string): { key: string; tally: Tally; cost: number }[] {
  const groups = new Map<string, { tally: Tally; cost: number }>();
  for (const bucket of buckets) {
    const name = key(bucket);
    const entry = groups.get(name) ?? { tally: blankTally(), cost: 0 };
    add(entry.tally, bucket);
    entry.cost += bucket.cost;
    groups.set(name, entry);
  }
  return [...groups.entries()].map(([name, entry]) => ({ key: name, ...entry })).sort((a, b) => b.tally.total - a.tally.total);
}

async function groupActivity(range: Range) {
  const window = { created_at: { $gte: range.from, $lte: range.to } };
  // Rankings break a tie by name, so the same data always lists in the same order.
  const [actions, topGroups, people] = await Promise.all([
    WaGroupActionModel.aggregate<{ _id: string; count: number; failed: number; people: number }>([
      { $match: window },
      { $group: { _id: '$action', count: { $sum: 1 }, failed: { $sum: { $cond: ['$ok', 0, 1] } }, people: { $sum: '$people_count' } } },
    ]),
    WaCommunicationModel.aggregate<{ _id: { jid: string; name: string }; count: number; failed: number }>([
      { $match: { ...window, recipient_kind: 'GROUP', status: { $in: ['SENT', 'DELIVERED', 'READ', 'FAILED'] } } },
      { $group: { _id: { jid: '$destination', name: '$destination_name' }, count: { $sum: 1 }, failed: { $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] } } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: 10 },
    ]),
    WaCommunicationModel.aggregate<{ _id: string; count: number }>([
      { $match: { ...window, initiated_by_name: { $nin: ['', null] }, status: { $in: ['SENT', 'DELIVERED', 'READ'] } } },
      { $group: { _id: '$initiated_by_name', count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: 10 },
    ]),
  ]);
  const byAction = new Map(actions.map((row) => [row._id, row]));
  return {
    group_actions: WA_GROUP_ACTIONS.map((action) => ({ action, count: byAction.get(action)?.count ?? 0, failed: byAction.get(action)?.failed ?? 0, people: byAction.get(action)?.people ?? 0 })),
    top_groups: topGroups.map((row) => ({ group_jid: row._id.jid, group_name: row._id.name, messages: row.count, failed: row.failed })),
    top_senders: people.map((row) => ({ name: row._id, messages: row.count })),
  };
}

const toTally = (tally: Tally) => ({ ...tally });

export async function whatsappActivity(from?: string | null, to?: string | null) {
  const range = rangeOf(from, to);
  const [buckets, days, reasons, groups] = await Promise.all([
    Promise.all(SOURCES.map((spec) => bucketsOf(spec, range))).then((rows) => rows.flat()),
    Promise.all(SOURCES.map((spec) => dailyOf(spec, range))).then((rows) => rows.flat()),
    Promise.all(SOURCES.map((spec) => reasonsOf(spec, range))).then((rows) => rows.flat()),
    groupActivity(range),
  ]);
  const total = buckets.reduce((tally, bucket) => add(tally, bucket), blankTally());
  const daily = new Map<string, { day: string; openwa: number; aisensy: number }>();
  for (const { day, provider, count } of days) {
    const entry = daily.get(day) ?? { day, openwa: 0, aisensy: 0 };
    if (provider === 'AISENSY') entry.aisensy += count;
    else entry.openwa += count;
    daily.set(day, entry);
  }
  const merged = new Map<string, { reason: string; provider: string; count: number }>();
  for (const row of reasons) {
    const key = `${row.provider}|${row.reason}`;
    merged.set(key, { ...row, count: (merged.get(key)?.count ?? 0) + row.count });
  }
  return {
    from: range.from.toISOString(),
    to: range.to.toISOString(),
    totals: { ...toTally(total), cost: buckets.reduce((sum, bucket) => sum + bucket.cost, 0) },
    by_provider: tallyBy(buckets, (bucket) => bucket.provider).map(({ key, tally, cost }) => ({ provider: key, ...toTally(tally), cost })),
    by_channel: tallyBy(buckets, (bucket) => `${bucket.provider}|${bucket.channel}`).map(({ key, tally, cost }) => {
      const [provider, channel] = key.split('|');
      return { provider, channel, ...toTally(tally), cost };
    }),
    by_recipient: tallyBy(buckets, (bucket) => bucket.recipient).map(({ key, tally }) => ({ recipient_kind: key, ...toTally(tally) })),
    daily: [...daily.values()].sort((a, b) => a.day.localeCompare(b.day)),
    top_failures: [...merged.values()].sort((a, b) => b.count - a.count).slice(0, 10),
    ...groups,
  };
}
