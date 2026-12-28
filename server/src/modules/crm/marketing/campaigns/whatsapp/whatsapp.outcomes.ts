import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { AISENSY_OUTCOMES, campaignOutcome, type AisensyContactOutcome, type AisensyOutcome } from '@modules/platform/aisensy/aisensy.insights';
import { isProjectApiConfigured } from '@modules/platform/aisensy/aisensy.project';
import { WaPreferenceEventModel } from '@modules/platform/whatsapp/waPreference.model';
import { WaCampaignModel, type WaCampaignDoc } from '../../waCampaign.model';
import { WaCampaignRecipientModel, type WaCampaignRecipientDoc } from '../../waCampaignRecipient.model';
import { refreshCounts } from '../campaignEngine';
import { recordEvent } from '../campaignEvent.service';
import { CAMPAIGN_ENGINE, DAY_MS, MINUTE_MS, type CampaignEventKind } from '../campaign.types';
import { billCampaign } from './whatsapp.billing';
import { whatsappEngine } from './whatsapp.engine';
import { parseDeliveryReceipt, type DeliveryReceipt } from '@modules/platform/whatsapp/delivery/delivery.receipt';

/**
 * What happened to a WhatsApp message after AiSensy took it: delivered, read,
 * answered, its button pressed, or refused by WhatsApp. AiSensy is asked every
 * few minutes; a receipt it posts by itself is taken as well, and either way a
 * thing is only ever recorded once.
 */

type Stamp = 'delivered_at' | 'read_at' | 'replied_at' | 'clicked_at';

const STAMP: Readonly<Record<Exclude<AisensyOutcome, 'FAILED'>, { field: Stamp; kind: CampaignEventKind }>> = {
  DELIVERED: { field: 'delivered_at', kind: 'DELIVERED' },
  READ: { field: 'read_at', kind: 'OPENED' },
  REPLIED: { field: 'replied_at', kind: 'REPLIED' },
  CLICKED: { field: 'clicked_at', kind: 'CLICKED' },
};

/** WhatsApp took it from AiSensy and could not deliver it. Nothing is paid for it. */
export const UNDELIVERED = 'WhatsApp could not deliver this message';

/** What WhatsApp said about a failure, when it said anything. */
export interface OutcomeFailure {
  code: string;
  reason: string;
}

const NO_FAILURE: OutcomeFailure = { code: '', reason: '' };

/** Record one thing that happened to one message, the first time it is heard of. */
export async function recordOutcome(row: WaCampaignRecipientDoc, outcome: AisensyOutcome, at: Date, failure: OutcomeFailure = NO_FAILURE): Promise<boolean> {
  if (outcome === 'FAILED') {
    // The provider's own words when it gave any; the plain fact otherwise — never a reason made up here.
    const reason = failure.reason ? failure.reason.slice(0, 500) : UNDELIVERED;
    const set = { status: 'FAILED', reason, cost: 0, failed_at: at, failure_code: failure.code, failure_reason: failure.reason.slice(0, 1000) };
    // A failure already recorded with no reason takes the reason once it is known.
    const open = failure.reason ? { $or: [{ status: 'SENT' }, { status: 'FAILED', reason: UNDELIVERED }] } : { status: 'SENT' };
    const { modifiedCount } = await WaCampaignRecipientModel.updateOne({ _id: row._id, delivered_at: null, ...open }, { $set: set });
    return modifiedCount > 0;
  }
  const { field, kind } = STAMP[outcome];
  const { modifiedCount } = await WaCampaignRecipientModel.updateOne({ _id: row._id, [field]: null }, { $set: { [field]: at } });
  if (modifiedCount === 0) return false;
  // Read, answered or pressed: it was delivered, whether or not that was heard first.
  if (field !== 'delivered_at') await WaCampaignRecipientModel.updateOne({ _id: row._id, delivered_at: null }, { $set: { delivered_at: at } });
  const { _id, person_type, person_id } = row;
  await recordEvent({ channel: 'WHATSAPP', campaign_id: row.campaign_id, recipient: person_type ? { _id, person_type, person_id } : null, kind, source: 'AISENSY', at });
  return true;
}

const has = (field: string) => ({ $sum: { $cond: [{ $ne: [{ $ifNull: [`$${field}`, null] }, null] }, 1, 0] } });

/** The counts its row shows, read from the rows. */
export async function refreshOutcomes(campaignId: string): Promise<void> {
  await refreshCounts(whatsappEngine, campaignId);
  const [counts] = await WaCampaignRecipientModel.aggregate<Record<string, number>>([
    { $match: { campaign_id: campaignId } },
    {
      $group: {
        _id: null,
        delivered_count: has('delivered_at'),
        read_count: has('read_at'),
        replied_count: has('replied_at'),
        unique_click_count: has('clicked_at'),
        unsubscribe_count: has('unsubscribed_at'),
      },
    },
  ]);
  if (!counts) return;
  const { delivered_count, read_count, replied_count, unique_click_count, unsubscribe_count } = counts;
  await WaCampaignModel.updateOne({ campaign_id: campaignId }, { $set: { delivered_count, read_count, replied_count, unique_click_count, unsubscribe_count } });
}

/** The same AiSensy campaign may be sent twice in a day: a figure belongs to the message sent nearest to when AiSensy says it was. */
const SAME_MESSAGE_MS = 30 * MINUTE_MS;

/** AiSensy's clock and ours may differ a little. */
const SLACK_MS = 5 * MINUTE_MS;

function isTheirs(row: WaCampaignRecipientDoc, contact: AisensyContactOutcome): boolean {
  if (!row.sent_at) return true;
  if (contact.sent_at) return Math.abs(row.sent_at.getTime() - contact.sent_at.getTime()) <= SAME_MESSAGE_MS;
  // It cannot have failed before it left: that was an earlier message to the same number.
  return !contact.failed_at || contact.failed_at.getTime() >= row.sent_at.getTime() - SLACK_MS;
}

const momentOf = (outcome: AisensyOutcome, contact: AisensyContactOutcome, now: Date): Date => {
  if (outcome === 'DELIVERED') return contact.delivered_at ?? now;
  if (outcome === 'FAILED') return contact.failed_at ?? now;
  return outcome === 'READ' ? (contact.read_at ?? now) : now;
};

async function syncOutcome(doc: WaCampaignDoc, rows: ReadonlyMap<string, WaCampaignRecipientDoc>, outcome: AisensyOutcome, from: Date, now: Date): Promise<void> {
  const contacts = await campaignOutcome(doc.aisensy_campaign_id, outcome, from, now);
  await inSequence(contacts, async (contact) => {
    const row = rows.get(contact.number);
    if (row && isTheirs(row, contact)) await recordOutcome(row, outcome, momentOf(outcome, contact, now), { code: contact.failure_code, reason: contact.failure_reason });
  });
}

/** How long after a campaign STOP is still an answer to it. */
const LEFT_AFTER_MS = 3 * DAY_MS;

async function noteLeaver(doc: WaCampaignDoc, row: WaCampaignRecipientDoc | undefined, at: Date): Promise<void> {
  if (!row?.sent_at || at < row.sent_at || at.getTime() - row.sent_at.getTime() > LEFT_AFTER_MS) return;
  const { modifiedCount } = await WaCampaignRecipientModel.updateOne({ _id: row._id, unsubscribed_at: null }, { $set: { unsubscribed_at: at } });
  if (modifiedCount === 0 || !row.person_type) return;
  const { _id, person_type, person_id } = row;
  await recordEvent({ channel: 'WHATSAPP', campaign_id: doc.campaign_id, recipient: { _id, person_type, person_id }, kind: 'UNSUBSCRIBED', source: 'PAGE', at });
}

/** Whoever asked to stop soon after this message left because of it. */
async function syncLeavers(doc: WaCampaignDoc, rows: ReadonlyMap<string, WaCampaignRecipientDoc>): Promise<void> {
  const events = await WaPreferenceEventModel.find({ destination: { $in: [...rows.keys()] }, enabled: false, category: 'marketing', created_at: { $gte: doc.started_at ?? new Date() } })
    .select('destination created_at')
    .lean<{ destination: string; created_at: Date }[]>();
  await inSequence(events, (event) => noteLeaver(doc, rows.get(event.destination), event.created_at));
}

const byNumber = (rows: readonly WaCampaignRecipientDoc[]) => new Map(rows.map((row) => [row.destination, row]));

/** Everything AiSensy knows of a campaign: what happened to each message, then what they were billed. */
async function readCampaign(doc: WaCampaignDoc, rows: ReadonlyMap<string, WaCampaignRecipientDoc>, from: Date, now: Date): Promise<void> {
  const unexplained = await WaCampaignRecipientModel.find({ campaign_id: doc.campaign_id, status: 'FAILED', reason: UNDELIVERED }).lean<WaCampaignRecipientDoc[]>();
  const failable = new Map([...byNumber(unexplained), ...rows]);
  await inSequence(AISENSY_OUTCOMES, (outcome) => syncOutcome(doc, outcome === 'FAILED' ? failable : rows, outcome, from, now));
  await billCampaign(doc, now);
}

export async function syncCampaign(doc: WaCampaignDoc, now = new Date()): Promise<void> {
  const sent = await WaCampaignRecipientModel.find({ campaign_id: doc.campaign_id, status: 'SENT' }).lean<WaCampaignRecipientDoc[]>();
  const rows = byNumber(sent);
  const from = new Date((doc.started_at ?? now).getTime() - SLACK_MS);
  await syncLeavers(doc, rows);
  let sync_error = '';
  try {
    if (doc.aisensy_campaign_id) await readCampaign(doc, rows, from, now);
  } catch (error) {
    // What was read before it failed is kept; the rest is asked for again.
    sync_error = error instanceof Error ? error.message.slice(0, 300) : 'AiSensy did not answer';
    logs.server.warn('campaigns', 'syncCampaign', { error, campaign_id: doc.campaign_id });
  }
  await refreshOutcomes(doc.campaign_id);
  await WaCampaignModel.updateOne({ _id: doc._id }, { $set: { synced_at: now, sync_error } });
}

/** How long after it started a campaign's figures still change, and how often they are asked for. */
const WATCHED_MS = 10 * DAY_MS;
const YOUNG_MS = DAY_MS;
const SYNC_YOUNG_MS = 5 * MINUTE_MS;
const SYNC_OLD_MS = 60 * MINUTE_MS;
const PER_TICK = 20;
/** How far back a campaign that was never billed is still asked about. */
const UNBILLED_MS = 90 * DAY_MS;

/** Read what happened to recent campaigns: every few minutes on the first day, hourly after it. An older one is read until its bill is known. */
export async function syncOutcomes(now = new Date()): Promise<number> {
  if (!(await isProjectApiConfigured())) return 0;
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const notSince = (ms: number) => [{ synced_at: null }, { synced_at: { $lt: ago(ms) } }];
  const due = await WaCampaignModel.find({
    engine: CAMPAIGN_ENGINE,
    sent_count: { $gt: 0 },
    $or: [
      { started_at: { $gte: ago(YOUNG_MS) }, $or: notSince(SYNC_YOUNG_MS) },
      { started_at: { $gte: ago(WATCHED_MS), $lt: ago(YOUNG_MS) }, $or: notSince(SYNC_OLD_MS) },
      { started_at: { $gte: ago(UNBILLED_MS), $lt: ago(WATCHED_MS) }, billed_at: null, aisensy_campaign_id: { $gt: '' }, $or: notSince(SYNC_OLD_MS) },
    ],
  })
    .sort({ synced_at: 1 })
    .limit(PER_TICK);
  await inSequence(due, (doc) => syncCampaign(doc, now).catch((error) => logs.server.error('campaigns', 'syncOutcomes', { error, campaign_id: doc.campaign_id })));
  return due.length;
}

/** A receipt as the webhook router hands it over: the full delivery receipt, plus the older campaign word. */
export type Receipt = DeliveryReceipt & { outcome: AisensyOutcome | null };

const OUTCOME_OF: Readonly<Partial<Record<DeliveryReceipt['state'], AisensyOutcome>>> = { DELIVERED: 'DELIVERED', READ: 'READ', REPLIED: 'REPLIED', FAILED: 'FAILED' };

/** A delivery receipt anywhere in what AiSensy posted, or null when it is something else. */
export function parseReceipt(body: unknown): Receipt | null {
  const receipt = parseDeliveryReceipt(body);
  return receipt
    ? { ...receipt, outcome: OUTCOME_OF[receipt.state] ?? null }
    : null;
}

/**
 * Take a receipt AiSensy posted, whichever send it is about: a campaign
 * recipient or any message in the WhatsApp log. False when no send of ours
 * carries its id. Loaded on first use: the delivery module records campaign
 * outcomes through this file, so a static import would close a cycle.
 */
export async function takeReceipt(receipt: DeliveryReceipt, webhookId = ''): Promise<boolean> {
  const { applyReceipt } = await import('@modules/platform/whatsapp/delivery/delivery.apply');
  const result = await applyReceipt(receipt, { source: 'WEBHOOK', webhook_id: webhookId });
  return result.matched !== 'NONE';
}
