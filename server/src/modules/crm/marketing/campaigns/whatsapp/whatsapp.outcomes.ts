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
import { whatsappEngine } from './whatsapp.engine';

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

/** Record one thing that happened to one message, the first time it is heard of. */
export async function recordOutcome(row: WaCampaignRecipientDoc, outcome: AisensyOutcome, at: Date): Promise<boolean> {
  if (outcome === 'FAILED') {
    const { modifiedCount } = await WaCampaignRecipientModel.updateOne({ _id: row._id, status: 'SENT', delivered_at: null }, { $set: { status: 'FAILED', reason: UNDELIVERED, cost: 0 } });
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

const isTheirs = (row: WaCampaignRecipientDoc, contact: AisensyContactOutcome): boolean =>
  !contact.sent_at || !row.sent_at || Math.abs(row.sent_at.getTime() - contact.sent_at.getTime()) <= SAME_MESSAGE_MS;

const momentOf = (outcome: AisensyOutcome, contact: AisensyContactOutcome, now: Date): Date => {
  if (outcome === 'DELIVERED') return contact.delivered_at ?? now;
  return outcome === 'READ' ? (contact.read_at ?? now) : now;
};

async function syncOutcome(doc: WaCampaignDoc, rows: ReadonlyMap<string, WaCampaignRecipientDoc>, outcome: AisensyOutcome, from: Date, now: Date): Promise<void> {
  const contacts = await campaignOutcome(doc.aisensy_campaign_id, outcome, from, now);
  await inSequence(contacts, async (contact) => {
    const row = rows.get(contact.number);
    if (row && isTheirs(row, contact)) await recordOutcome(row, outcome, momentOf(outcome, contact, now));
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

/** AiSensy's clock and ours may differ a little. */
const SLACK_MS = 5 * MINUTE_MS;

export async function syncCampaign(doc: WaCampaignDoc, now = new Date()): Promise<void> {
  const sent = await WaCampaignRecipientModel.find({ campaign_id: doc.campaign_id, status: 'SENT' }).lean<WaCampaignRecipientDoc[]>();
  const rows = new Map(sent.map((row) => [row.destination, row]));
  const from = new Date((doc.started_at ?? now).getTime() - SLACK_MS);
  await syncLeavers(doc, rows);
  let sync_error = '';
  try {
    if (doc.aisensy_campaign_id) await inSequence(AISENSY_OUTCOMES, (outcome) => syncOutcome(doc, rows, outcome, from, now));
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

/** Read what happened to recent campaigns: every few minutes on the first day, hourly after it. */
export async function syncOutcomes(now = new Date()): Promise<number> {
  if (!(await isProjectApiConfigured())) return 0;
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const notSince = (ms: number) => [{ synced_at: null }, { synced_at: { $lt: ago(ms) } }];
  const due = await WaCampaignModel.find({
    engine: CAMPAIGN_ENGINE,
    sent_count: { $gt: 0 },
    started_at: { $gte: ago(WATCHED_MS) },
    $or: [
      { started_at: { $gte: ago(YOUNG_MS) }, $or: notSince(SYNC_YOUNG_MS) },
      { started_at: { $lt: ago(YOUNG_MS) }, $or: notSince(SYNC_OLD_MS) },
    ],
  })
    .sort({ synced_at: 1 })
    .limit(PER_TICK);
  await inSequence(due, (doc) => syncCampaign(doc, now).catch((error) => logs.server.error('campaigns', 'syncOutcomes', { error, campaign_id: doc.campaign_id })));
  return due.length;
}

interface Receipt {
  message_id: string;
  outcome: AisensyOutcome;
  at: Date | null;
}

const STATUS: Readonly<Record<string, AisensyOutcome>> = { DELIVERED: 'DELIVERED', READ: 'READ', FAILED: 'FAILED', UNDELIVERED: 'FAILED' };
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const firstText = (row: Record<string, unknown>, keys: readonly string[]): string => {
  const found = keys.map((key) => row[key]).find((value) => typeof value === 'string' && value.trim());
  return typeof found === 'string' ? found.trim() : '';
};

function receiptOf(row: Record<string, unknown>): Receipt | null {
  const outcome = STATUS[firstText(row, ['status', 'message_status', 'messageStatus']).toUpperCase()];
  const message_id = firstText(row, ['submitted_message_id', 'submittedMessageId', 'messageId', 'message_id']);
  if (!outcome || !message_id) return null;
  const said = firstText(row, outcome === 'READ' ? ['read_at', 'readAt'] : ['delivered_at', 'deliveredAt']);
  const at = new Date(said);
  return { message_id, outcome, at: said && !Number.isNaN(at.getTime()) ? at : null };
}

/** A delivery receipt anywhere in what AiSensy posted, or null when it is something else. */
export function parseReceipt(body: unknown, depth = 3): Receipt | null {
  if (!isObject(body)) return null;
  const here = receiptOf(body);
  if (here || depth === 0) return here;
  for (const value of Object.values(body)) {
    const found = parseReceipt(value, depth - 1);
    if (found) return found;
  }
  return null;
}

/** Take a receipt AiSensy posted. False when it is about a message no campaign sent. */
export async function takeReceipt(receipt: Receipt, now = new Date()): Promise<boolean> {
  const row = await WaCampaignRecipientModel.findOne({ submitted_message_id: receipt.message_id }).lean<WaCampaignRecipientDoc>();
  if (!row) return false;
  if (await recordOutcome(row, receipt.outcome, receipt.at ?? now)) await refreshOutcomes(row.campaign_id);
  return true;
}
