import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { sendCampaign } from '@modules/platform/aisensy/aisensy.gateway';
import { communicationsMuted } from '@modules/platform/e2eRun/e2eRun.mute';
import { logs } from '@observability/log';
import { isWhatsappDestination } from '@utils/phone';
import { WA_EVENT_BY_KEY } from '../whatsapp.events';
import { WA_OTP_EVENT_KEY } from '../whatsapp.manualLog';
import { waPreferenceAllows } from '../whatsapp.service';
import { WaEventSettingModel } from '../waEventSetting.model';
import { WaMessageLogModel, type IWaMessageLog } from '../waMessageLog.model';
import type { Actor } from './delivery.actor';
import { messageLogState } from './delivery.lifecycle';

/**
 * A person sending a failed message again, from the drawer or the MCP — once,
 * on purpose, after confirming.
 *
 * It goes through the same gates an automatic send does (platform muted for a
 * test run, the scenario switched off, the number, the person's own opt-out),
 * never repeats a one-time code (the code is never stored), and never touches
 * a message whose fate is unknown: only FAILED or REJECTED. The original row is
 * left as it was; the new attempt is its own row pointing back at it
 * (`retry_of`), so both stay in the log and each is billed and tracked alone.
 *
 * Two presses at once cannot both send: the original's `retry_count` is
 * claimed with a conditional increment before anything goes to AiSensy.
 */

export type RetryRefusal = 'NOT_FOUND' | 'NOT_FAILED' | 'ONE_TIME_CODE' | 'MUTED' | 'SWITCHED_OFF' | 'INVALID_NUMBER' | 'OPTED_OUT' | 'ALREADY_RETRYING';

export interface RetryResult {
  /** The new row, or '' when nothing was sent. */
  log_id: string;
  /** SUBMITTED when AiSensy accepted it, REJECTED when it refused, or the refusal when nothing was sent. */
  delivery_status: string;
  message_id: string;
  reason: string;
}

function refuse(code: RetryRefusal, message: string): never {
  throw new GraphQLError(message, {
    extensions: {
      code: code === 'NOT_FOUND' ? 'NOT_FOUND' : 'BAD_USER_INPUT',
      reason: code,
    },
  });
}

async function checkGates(row: IWaMessageLog): Promise<void> {
  const state = messageLogState(row);
  if (state !== 'FAILED' && state !== 'REJECTED') refuse('NOT_FAILED', 'Only a failed or rejected message can be sent again');
  if (row.event_key === WA_OTP_EVENT_KEY)
    refuse('ONE_TIME_CODE', 'A one-time code is never stored, so it cannot be sent again; ask the person to request a new code');
  if (await communicationsMuted()) refuse('MUTED', 'WhatsApp sends are paused for a test run');
  if (WA_EVENT_BY_KEY.has(row.event_key)) {
    const setting = await WaEventSettingModel.findOne({
      event_key: row.event_key,
    })
      .select('enabled')
      .lean();
    if (setting?.enabled === false) refuse('SWITCHED_OFF', 'This scenario is switched off in WhatsApp settings');
  }
  if (!isWhatsappDestination(row.destination)) refuse('INVALID_NUMBER', 'The number is not a valid WhatsApp number');
  if (!(await waPreferenceAllows(row.destination, row.category))) refuse('OPTED_OUT', 'The recipient has switched this kind of message off');
}

/** How long a retry in flight holds its row before it is taken as crashed. */
export const RETRY_LEASE_MS = 2 * 60 * 1000;

export async function retryMessage(id: string, actor: Actor): Promise<RetryResult> {
  if (!isValidObjectId(id)) refuse('NOT_FOUND', 'That message is not in the log');
  const row = await WaMessageLogModel.findById(id).lean<IWaMessageLog>();
  if (!row) return refuse('NOT_FOUND', 'That message is not in the log');
  await checkGates(row);

  // Held until the send below is done, so a second press while it is in flight is refused rather than
  // billed twice. `null` also matches rows written before the field existed. A crash frees it after the lease.
  const now = new Date();
  const claimed = await WaMessageLogModel.updateOne(
    // The count read above must still stand: a press that read the row before another finished is late.
    { _id: row._id, retry_count: row.retry_count ?? null, $or: [{ retrying_at: null }, { retrying_at: { $lt: new Date(now.getTime() - RETRY_LEASE_MS) } }] },
    { $set: { retrying_at: now }, $inc: { retry_count: 1 } }
  );
  if (claimed.modifiedCount !== 1) refuse('ALREADY_RETRYING', 'Someone is already sending this message again');
  try {
    return await sendAgain(row, actor);
  } finally {
    await WaMessageLogModel.updateOne({ _id: row._id }, { $set: { retrying_at: null } });
  }
}

async function sendAgain(row: IWaMessageLog, actor: Actor): Promise<RetryResult> {

  const startedAt = Date.now();
  let messageId = '';
  let reason = '';
  try {
    messageId = await sendCampaign({
      campaign_name: row.campaign,
      destination: row.destination,
      user_name: row.user_name || 'there',
      template_params: row.params ?? [],
      media: row.media_url ? { url: row.media_url, filename: row.media_filename } : undefined,
      buttons: row.button_values?.length
        ? row.button_values.map((button) => ({
            index: button.index,
            value: button.value,
          }))
        : undefined,
      actor_id: actor.id,
    });
  } catch (error) {
    reason = error instanceof Error ? error.message.slice(0, 500) : 'AiSensy rejected the message';
    logs.server.warn('whatsapp', 'manualRetry', {
      error,
      event: row.event_key,
    });
  }

  const created = await WaMessageLogModel.create({
    event_key: row.event_key,
    campaign: row.campaign,
    category: row.category,
    audience: row.audience,
    entity_id: row.entity_id,
    recipient_user_id: row.recipient_user_id,
    destination: row.destination,
    user_name: row.user_name,
    status: reason ? 'FAILED' : 'SENT',
    reason,
    params: row.params ?? [],
    media_url: row.media_url,
    media_filename: row.media_filename,
    submitted_message_id: messageId,
    template_category: row.template_category,
    msg_rate: row.msg_rate,
    duration_ms: Date.now() - startedAt,
    // The original already used (or never held) the event's slot; a retry a person asked for must not be refused by it.
    holds_slot: false,
    button_values: row.button_values ?? [],
    retry_of: row._id,
    retry_count: (row.retry_count ?? 0) + 1,
    initiated_by_id: actor.id,
    initiated_by_name: actor.name,
  });
  return {
    log_id: String(created._id),
    delivery_status: reason ? 'REJECTED' : 'SUBMITTED',
    message_id: messageId,
    reason,
  };
}
