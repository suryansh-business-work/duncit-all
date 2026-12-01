import type { Model, Types } from 'mongoose';
import { logs } from '@observability/log';
import { chunks } from '@utils/chunks';
import { inSequence } from '@utils/in-sequence';
import { CAMPAIGN_ENGINE, MINUTE_MS, type CampaignChannel, type RecipientStatus, type SkipReason } from './campaign.types';
import type { CampaignCommon } from './campaignCommon';
import { campaignSettings, quietUntil } from './campaignSettings.service';
import type { CampaignSettings } from './campaignSettings.model';
import { skipCounts, type Planned, type ReachPlan, type Skipped } from './reach/reach.types';

/**
 * How a message campaign goes out, for email and WhatsApp alike.
 *
 * Launching only writes a state. The cluster tick then prepares the campaign —
 * every person in the audience becomes a row, waiting or left out with the
 * reason — and sends a batch of it at a time, claiming each row before the
 * message leaves. So a restart, a second process or a pause never writes to
 * anybody twice, and nothing walks an audience inside somebody's request.
 */

export interface EngineDoc extends CampaignCommon {
  _id: Types.ObjectId;
  campaign_id: string;
  name: string;
  status: string;
  scheduled_at?: Date | null;
  sent_at?: Date | null;
  error?: string | null;
  recipient_count: number;
}

export interface EngineRow {
  _id: Types.ObjectId;
  campaign_id: string;
  status: RecipientStatus;
  reason_code: SkipReason | '';
  reason: string;
  attempts: number;
  claimed_at: Date | null;
  sent_at: Date | null;
}

/** What became of one message, and what its row keeps of it. */
export interface Delivery {
  status: 'SENT' | 'SKIPPED' | 'FAILED';
  reason_code?: SkipReason;
  reason?: string;
  set?: Record<string, unknown>;
}

/** Why a whole campaign cannot go on right now: it waits, or it stops and somebody has to act. */
export type Gate = { pause: string } | null;

export interface MessageEngine<TDoc extends EngineDoc, TRow extends EngineRow> {
  channel: CampaignChannel;
  campaigns: Model<TDoc>;
  rows: Model<TRow>;
  perMinute(settings: CampaignSettings): number;
  plan(doc: TDoc): Promise<ReachPlan>;
  /** The channel's own part of a row. */
  toRow(doc: TDoc, planned: Planned): Record<string, unknown>;
  /** How many people the campaign says it is for; whoever can be reached unless the channel counts otherwise. */
  recipientCount?(plan: ReachPlan): number;
  /** Anything to settle once, before the first message. */
  beforeFirst?(doc: TDoc): Promise<void>;
  gate?(doc: TDoc): Promise<Gate>;
  deliver(doc: TDoc, row: TRow): Promise<Delivery>;
  afterLast?(doc: TDoc): Promise<void>;
}

type AnyEngine = MessageEngine<EngineDoc, EngineRow>;

/** A row claimed this long ago was cut off mid-send: it may have gone out, so it is never sent again. */
const STUCK_MS = 10 * MINUTE_MS;
export const INTERRUPTED = 'Interrupted while it was being sent. It may have gone out, so it is not sent again.';

/** Going out, and launched by this engine: what an older one left half-sent is never touched. */
const LAUNCHED = { engine: CAMPAIGN_ENGINE, status: 'SENDING' };

/** Start every campaign whose time has come. Returns how many started. */
export async function promoteDue(engine: AnyEngine, now: Date): Promise<number> {
  const due = await engine.campaigns.findOneAndUpdate(
    { status: 'SCHEDULED', scheduled_at: { $ne: null, $lte: now } },
    { $set: { status: 'SENDING', engine: CAMPAIGN_ENGINE, started_at: now, prepared_at: null, hold_until: null, hold_reason: '', error: null } },
    { sort: { scheduled_at: 1 } }
  );
  return due ? 1 + (await promoteDue(engine, now)) : 0;
}

export const isDuplicate = (error: unknown): boolean => (error as { code?: number }).code === 11000;

/** Write rows down, keeping the ones an earlier attempt already wrote. */
async function writeRows(engine: AnyEngine, rows: readonly Record<string, unknown>[]): Promise<void> {
  await inSequence(chunks(rows, 1_000), async (chunk) => {
    try {
      await engine.rows.insertMany(chunk, { ordered: false });
    } catch (error) {
      if (!isDuplicate(error)) throw error;
    }
  });
}

/** One row per person: whoever is written to holds their address, whoever is not holds their own place. */
function rowsOf(engine: AnyEngine, doc: EngineDoc, plan: ReachPlan): Record<string, unknown>[] {
  const base = { campaign_id: doc.campaign_id };
  const send = plan.send.map((planned) => ({ ...base, ...engine.toRow(doc, planned), slot: planned.address, status: 'PENDING' }));
  const skip = plan.skip.map((row: Skipped, index) => ({
    ...base,
    ...engine.toRow(doc, row),
    slot: `-${row.person.type}:${row.person.id?.toHexString() ?? index}:${row.address}`,
    status: 'SKIPPED',
    reason_code: row.reason,
  }));
  return [...send, ...skip];
}

const fail = (engine: AnyEngine, doc: EngineDoc, error: string) =>
  engine.campaigns.updateOne({ _id: doc._id }, { $set: { status: 'FAILED', error, sent_at: new Date() } });

async function prepare(engine: AnyEngine, doc: EngineDoc): Promise<void> {
  const plan = await engine.plan(doc);
  await writeRows(engine, rowsOf(engine, doc, plan));
  const total = plan.send.length + plan.skip.length;
  const check = { total, reachable: plan.send.length, skips: skipCounts(plan.skip), at: new Date() };
  await engine.campaigns.updateOne({ _id: doc._id }, { $set: { check, recipient_count: engine.recipientCount?.(plan) ?? plan.send.length, skipped_count: plan.skip.length } });
  if (plan.send.length === 0) {
    await fail(engine, doc, total === 0 ? 'There is nobody in this audience' : 'Nobody in this audience can be reached');
    return;
  }
  await engine.beforeFirst?.(doc);
  await engine.campaigns.updateOne({ _id: doc._id, status: 'SENDING' }, { $set: { prepared_at: new Date() } });
}

const messageOf = (error: unknown): string => (error instanceof Error && error.message) || 'Something went wrong while sending';

/** Prepare every launched campaign that has not been. One that cannot be fails with the reason, and the others go on. */
export async function prepareLaunched(engine: AnyEngine): Promise<void> {
  const docs = await engine.campaigns.find({ ...LAUNCHED, prepared_at: null }).sort({ started_at: 1 });
  await inSequence(docs, async (doc) => {
    try {
      await prepare(engine, doc);
    } catch (error) {
      logs.server.error('campaigns', 'prepare', { error, channel: engine.channel, campaign_id: doc.campaign_id });
      await fail(engine, doc, messageOf(error));
    }
  });
}

/** The counts, read from the rows: they are the truth after a pause, a retry or a restart. */
export async function refreshCounts(engine: AnyEngine, campaignId: string): Promise<Record<RecipientStatus, number>> {
  const groups = await engine.rows.aggregate<{ _id: RecipientStatus; n: number }>([
    { $match: { campaign_id: campaignId } },
    { $group: { _id: '$status', n: { $sum: 1 } } },
  ]);
  const counts: Record<RecipientStatus, number> = { PENDING: 0, SENDING: 0, SENT: 0, SKIPPED: 0, FAILED: 0 };
  for (const group of groups) counts[group._id] = group.n;
  await engine.campaigns.updateOne(
    { campaign_id: campaignId },
    { $set: { sent_count: counts.SENT, skipped_count: counts.SKIPPED, failed_count: counts.FAILED } }
  );
  return counts;
}

/** Fail whoever was being written to when a process went away. */
export async function unstick(engine: AnyEngine, now: Date): Promise<void> {
  await engine.rows.updateMany(
    { status: 'SENDING', claimed_at: { $lt: new Date(now.getTime() - STUCK_MS) } },
    { $set: { status: 'FAILED', reason: INTERRUPTED } }
  );
}

/** The next person, claimed so that no other run can write to them too. */
const claimNext = (engine: AnyEngine, campaignId: string) =>
  engine.rows
    .findOneAndUpdate(
      { campaign_id: campaignId, status: 'PENDING' },
      { $set: { status: 'SENDING', claimed_at: new Date() }, $inc: { attempts: 1 } },
      { sort: { _id: 1 }, new: true }
    )
    .lean<EngineRow>();

async function settle(engine: AnyEngine, row: EngineRow, delivery: Delivery): Promise<void> {
  const { status, reason_code = '', reason = '', set = {} } = delivery;
  const sent_at = status === 'SENT' ? new Date() : null;
  await engine.rows.updateOne({ _id: row._id }, { $set: { ...set, status, reason_code, reason, sent_at } });
}

export async function deliverOne(engine: AnyEngine, doc: EngineDoc, row: EngineRow): Promise<void> {
  try {
    await settle(engine, row, await engine.deliver(doc, row));
  } catch (error) {
    logs.server.error('campaigns', 'deliver', { error, channel: engine.channel, campaign_id: doc.campaign_id });
    await settle(engine, row, { status: 'FAILED', reason: messageOf(error) });
  }
}

export const stillSending = (engine: AnyEngine, doc: EngineDoc) => engine.campaigns.exists({ _id: doc._id, status: 'SENDING' });

/** Done once nobody is waiting: SENT when anybody was reached, or FAILED with why the first was not. */
export async function finishIfDone(engine: AnyEngine, doc: EngineDoc): Promise<void> {
  const counts = await refreshCounts(engine, doc.campaign_id);
  if (counts.PENDING + counts.SENDING > 0) return;
  const reached = counts.SENT > 0;
  const refused = reached ? null : await engine.rows.findOne({ campaign_id: doc.campaign_id, reason: { $ne: '' } }).sort({ _id: 1 }).lean<EngineRow>();
  const error = reached ? null : ['No message could be delivered', refused?.reason].filter(Boolean).join(': ');
  const done = await engine.campaigns.findOneAndUpdate(
    { _id: doc._id, status: 'SENDING' },
    { $set: { status: reached ? 'SENT' : 'FAILED', error, sent_at: new Date(), hold_until: null, hold_reason: '' } },
    { new: true }
  );
  if (done) await engine.afterLast?.(done);
}

/** Whether this campaign may send now. Quiet hours make it wait; a channel's own gate stops it until somebody acts. */
export async function mayGo(engine: AnyEngine, doc: EngineDoc, settings: CampaignSettings, now: Date): Promise<boolean> {
  const until = doc.ignore_quiet ? null : quietUntil(settings, now);
  if (until) {
    await engine.campaigns.updateOne({ _id: doc._id }, { $set: { hold_until: until, hold_reason: 'QUIET_HOURS' } });
    return false;
  }
  const gate = await engine.gate?.(doc);
  if (gate) {
    await engine.campaigns.updateOne({ _id: doc._id, status: 'SENDING' }, { $set: { status: 'PAUSED', error: gate.pause, hold_until: null, hold_reason: '' } });
    return false;
  }
  if (doc.hold_until) await engine.campaigns.updateOne({ _id: doc._id }, { $set: { hold_until: null, hold_reason: '' } });
  return true;
}

/** Write to the next few. A pause or a cancel takes effect on the next message, not on the next batch. */
async function sendNext(engine: AnyEngine, doc: EngineDoc, left: number): Promise<void> {
  if (left === 0 || !(await stillSending(engine, doc))) return;
  const row = await claimNext(engine, doc.campaign_id);
  if (!row) return;
  await deliverOne(engine, doc, row);
  await sendNext(engine, doc, left - 1);
}

/** Send one batch, shared between the campaigns that are going out. */
export async function sendBatch(engine: AnyEngine, tickMs: number, now: Date): Promise<void> {
  const settings = await campaignSettings();
  await unstick(engine, now);
  const docs = await engine.campaigns.find({ ...LAUNCHED, prepared_at: { $ne: null } }).sort({ started_at: 1 });
  if (docs.length === 0) return;
  const budget = Math.max(1, Math.round((engine.perMinute(settings) * tickMs) / MINUTE_MS));
  const share = Math.max(1, Math.floor(budget / docs.length));
  await inSequence(docs, async (doc) => {
    if (!(await mayGo(engine, doc, settings, now))) return;
    await sendNext(engine, doc, share);
    await finishIfDone(engine, doc);
  });
}

/** One tick of one channel: start what is due, prepare what was launched, send a batch. */
export async function runEngineTick(engine: AnyEngine, tickMs: number, now: Date): Promise<void> {
  await promoteDue(engine, now);
  await prepareLaunched(engine);
  await sendBatch(engine, tickMs, now);
}

/** An engine over its own documents, as the shared walk above reads it. */
export const asEngine = <TDoc extends EngineDoc, TRow extends EngineRow>(engine: MessageEngine<TDoc, TRow>): AnyEngine => engine as unknown as AnyEngine;
