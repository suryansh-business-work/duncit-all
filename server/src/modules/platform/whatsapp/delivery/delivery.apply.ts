import type { Types } from 'mongoose';
import { WaCampaignRecipientModel, type WaCampaignRecipientDoc } from '@modules/crm/marketing/waCampaignRecipient.model';
import { recordOutcome, refreshOutcomes } from '@modules/crm/marketing/campaigns/whatsapp/whatsapp.outcomes';
import { WaMessageLogModel, type IWaMessageLog } from '../waMessageLog.model';
import { MAX_DELIVERY_EVENTS, type DeliveryEvent, type DeliverySource } from './delivery.fields';
import { mayMove, messageLogState, recipientState, type DeliveryState } from './delivery.lifecycle';
import type { DeliveryReceipt } from './delivery.receipt';

/**
 * Write one receipt onto the message it is about — the only place a delivery
 * fact is ever stored, whether it came from a webhook, a reconciliation, a
 * replay or a manual refresh.
 *
 * Idempotent and monotonic by construction: each stamp is written only while
 * it is still empty (the update's own filter, so two receipts racing each
 * other cannot both win), and a receipt that would move a message backwards
 * (DELIVERED after READ, FAILED after DELIVERED) changes nothing. Replaying the
 * same post any number of times is therefore safe.
 */

export type DeliveryMatch = 'MESSAGE' | 'RECIPIENT' | 'NONE';

export interface ApplyResult {
  matched: DeliveryMatch;
  /** The row it was written to; empty when nothing matched. */
  id: string;
  /** Whether anything new was learned. False is a duplicate or an out-of-order receipt. */
  changed: boolean;
  /** The message's state after the receipt. */
  state: DeliveryState | null;
}

export interface ApplyOptions {
  source: DeliverySource;
  webhook_id?: string;
  now?: Date;
}

/** The stamp a state writes. REJECTED and the waiting states write none. */
const STAMP: Readonly<Partial<Record<DeliveryState, keyof IWaMessageLog>>> = {
  SENT: 'wa_sent_at',
  DELIVERED: 'delivered_at',
  READ: 'read_at',
  REPLIED: 'replied_at',
  FAILED: 'failed_at',
  EXPIRED: 'expired_at',
};

const DETAIL_MAX = 300;

function eventOf(receipt: DeliveryReceipt, at: Date, options: ApplyOptions): DeliveryEvent {
  const detail = [receipt.provider_status, receipt.failure_code, receipt.failure_reason].filter(Boolean).join(' · ');
  return {
    state: receipt.state,
    at,
    source: options.source,
    detail: detail.slice(0, DETAIL_MAX),
    webhook_id: options.webhook_id ?? '',
  };
}

/** What a receipt sets beyond its own stamp: the provider's word, Meta's id, and a failure's code and reason. */
function factsOf(receipt: DeliveryReceipt): Record<string, string> {
  const facts: Record<string, string> = {
    provider_status: receipt.provider_status,
  };
  if (receipt.wamid) facts.wamid = receipt.wamid;
  if (receipt.failure_code) facts.failure_code = receipt.failure_code;
  if (receipt.failure_reason) facts.failure_reason = receipt.failure_reason.slice(0, 1000);
  return facts;
}

const pushEvent = (event: DeliveryEvent) => ({
  delivery_events: { $each: [event], $slice: -MAX_DELIVERY_EVENTS },
});

/** Write the receipt onto a `WaMessageLog` row. */
async function applyToMessage(row: IWaMessageLog, receipt: DeliveryReceipt, options: ApplyOptions): Promise<ApplyResult> {
  const now = options.now ?? new Date();
  const current = messageLogState(row, now);
  const id = String(row._id);
  if (!mayMove(current, receipt.state)) {
    // Nothing to move, but Meta's id is still worth keeping the first time it is heard.
    if (receipt.wamid && !row.wamid) await WaMessageLogModel.updateOne({ _id: row._id, wamid: { $in: ['', null] } }, { $set: { wamid: receipt.wamid } });
    return { matched: 'MESSAGE', id, changed: false, state: current };
  }
  const at = receipt.at ?? now;
  const field = STAMP[receipt.state];
  const set: Record<string, unknown> = { ...factsOf(receipt) };
  if (field) set[field] = at;
  // Read or answered means it was delivered, whether or not that receipt came first.
  if ((receipt.state === 'READ' || receipt.state === 'REPLIED') && !row.delivered_at) set.delivered_at = at;
  const filter: Record<string, unknown> = { _id: row._id };
  if (field) filter[field] = null;
  const { modifiedCount } = await WaMessageLogModel.updateOne(filter, {
    $set: set,
    $push: pushEvent(eventOf(receipt, at, options)),
  });
  return {
    matched: 'MESSAGE',
    id,
    changed: modifiedCount > 0,
    state: modifiedCount > 0 ? receipt.state : current,
  };
}

/** The campaign outcomes `recordOutcome` already knows, for the states that have one. */
const OUTCOME = {
  DELIVERED: 'DELIVERED',
  READ: 'READ',
  REPLIED: 'REPLIED',
  FAILED: 'FAILED',
} as const;

/** Write the receipt onto a campaign recipient, through the campaign's own outcome recorder. */
async function applyToRecipient(row: WaCampaignRecipientDoc, receipt: DeliveryReceipt, options: ApplyOptions): Promise<ApplyResult> {
  const now = options.now ?? new Date();
  const current = recipientState(row, now);
  const id = String(row._id);
  if (!mayMove(current, receipt.state)) return { matched: 'RECIPIENT', id, changed: false, state: current };
  const at = receipt.at ?? now;
  const outcome = OUTCOME[receipt.state as keyof typeof OUTCOME];
  let changed: boolean;
  if (outcome) {
    changed = await recordOutcome(row, outcome, at, {
      code: receipt.failure_code,
      reason: receipt.failure_reason,
    });
  } else {
    const field = receipt.state === 'SENT' ? 'wa_sent_at' : 'expired_at';
    const { modifiedCount } = await WaCampaignRecipientModel.updateOne({ _id: row._id, [field]: null }, { $set: { [field]: at } });
    changed = modifiedCount > 0;
  }
  if (changed) {
    await WaCampaignRecipientModel.updateOne(
      { _id: row._id as Types.ObjectId },
      {
        $set: factsOf(receipt),
        $push: pushEvent(eventOf(receipt, at, options)),
      }
    );
    await refreshOutcomes(row.campaign_id);
  }
  return {
    matched: 'RECIPIENT',
    id,
    changed,
    state: changed ? receipt.state : current,
  };
}

/** The rows a receipt can name: by AiSensy's id, or by Meta's. */
function byIds(receipt: DeliveryReceipt): Record<string, unknown> {
  const ids: Record<string, unknown>[] = [{ submitted_message_id: receipt.message_id }];
  if (receipt.wamid) ids.push({ wamid: receipt.wamid });
  return { $or: ids };
}

/** Write a receipt onto whichever message it is about. `NONE` when no send of ours carries its id. */
export async function applyReceipt(receipt: DeliveryReceipt, options: ApplyOptions): Promise<ApplyResult> {
  const message = await WaMessageLogModel.findOne(byIds(receipt)).lean<IWaMessageLog>();
  if (message) return applyToMessage(message, receipt, options);
  const recipient = await WaCampaignRecipientModel.findOne(byIds(receipt)).lean<WaCampaignRecipientDoc>();
  if (recipient) return applyToRecipient(recipient, receipt, options);
  return { matched: 'NONE', id: '', changed: false, state: null };
}
