import { isValidObjectId } from 'mongoose';
import { WaCampaignModel } from '@modules/crm/marketing/waCampaign.model';
import { WaCampaignRecipientModel, type WaCampaignRecipientDoc } from '@modules/crm/marketing/waCampaignRecipient.model';
import { ownerNamesOf } from '@modules/crm/marketing/userNames';
import { WaCommunicationModel, type IWaCommunication } from '../waCommunication.model';
import { WaMessageLogModel, type IWaMessageLog } from '../waMessageLog.model';
import { catalogue, templateOfCampaign } from './delivery.catalogue';
import { resolveFailureCode } from './delivery.failures';
import { communicationState, FINAL_STATES, messageLogState, recipientState, type DeliveryState } from './delivery.lifecycle';
import { providerTrail } from './delivery.trail';
import { renderPreview, type MessagePreview } from './delivery.preview';
import { SOURCE_BY_EVENT_KEY } from './delivery.expressions';
import { timelineOf, type TimelineEntry } from './delivery.timeline';
import type { DeliveryRowKind } from './delivery.table';

/**
 * One message in full — the drawer behind a row of the unified log, and the
 * answer of the MCP's message-status tools. Every figure says where it came
 * from (`verification`, `data_source`), and anything the provider never
 * reported is left empty or null rather than filled in.
 */

/** How sure the state is: WhatsApp said so, only AiSensy's acceptance is known, or it never left. */
export type Verification = 'PROVIDER_CONFIRMED' | 'SUBMITTED_ONLY' | 'NOT_SENT';

/** Why a message cannot be sent again from the console. */
export type RetryBlock = '' | 'NOT_FAILED' | 'ONE_TIME_CODE' | 'CAMPAIGN_RECIPIENT' | 'OTHER_PROVIDER';

const OTP_KEY = 'AUTH_ONE_TIME_CODE';

export function verificationOf(state: DeliveryState): Verification {
  if (['SENT', 'DELIVERED', 'READ', 'REPLIED', 'FAILED', 'EXPIRED'].includes(state)) return 'PROVIDER_CONFIRMED';
  if (state === 'SUBMITTED' || state === 'UNKNOWN') return 'SUBMITTED_ONLY';
  return 'NOT_SENT';
}

function messageRetryBlock(state: DeliveryState, eventKey: string): RetryBlock {
  if (state !== 'FAILED' && state !== 'REJECTED') return 'NOT_FAILED';
  return eventKey === OTP_KEY ? 'ONE_TIME_CODE' : '';
}

const iso = (value: Date | null | undefined): string | null => (value instanceof Date ? value.toISOString() : null);

async function previewFor(campaignName: string, message: Parameters<typeof renderPreview>[1]) {
  const cat = await catalogue();
  const template = templateOfCampaign(cat, campaignName);
  if (!template)
    return {
      preview: null as MessagePreview | null,
      template: null,
      preview_unavailable: cat.error || 'TEMPLATE_NOT_FOUND',
    };
  return {
    preview: renderPreview(template, message),
    template,
    preview_unavailable: '',
  };
}

function stampsOf(row: Partial<Record<'wa_sent_at' | 'delivered_at' | 'read_at' | 'replied_at' | 'failed_at' | 'expired_at', Date | null>>) {
  return {
    SENT: row.wa_sent_at,
    DELIVERED: row.delivered_at,
    READ: row.read_at,
    REPLIED: row.replied_at,
    FAILED: row.failed_at,
    EXPIRED: row.expired_at,
  };
}

function timestamps(row: Parameters<typeof stampsOf>[0], submitted: Date | null) {
  return {
    submitted_at: iso(submitted),
    sent_at: iso(row.wa_sent_at),
    delivered_at: iso(row.delivered_at),
    read_at: iso(row.read_at),
    replied_at: iso(row.replied_at),
    failed_at: iso(row.failed_at),
    expired_at: iso(row.expired_at),
  };
}

const isoTimeline = (entries: TimelineEntry[]) => entries.map((entry) => ({ ...entry, at: entry.at.toISOString() }));

async function messageDetail(id: string) {
  const row = await WaMessageLogModel.findById(id).lean<IWaMessageLog>();
  if (!row) return null;
  const state = messageLogState(row);
  const submitted = row.status === 'SENT' ? row.created_at : null;
  const [{ preview, template, preview_unavailable }, retries, trail] = await Promise.all([
    previewFor(row.campaign, {
      params: row.params ?? [],
      media_url: row.media_url ?? '',
      button_values: row.button_values ?? [],
    }),
    WaMessageLogModel.find({ retry_of: row._id })
      .select('_id created_at status failed_at delivered_at read_at replied_at wa_sent_at expired_at')
      .sort({ created_at: 1 })
      .lean<IWaMessageLog[]>(),
    providerTrail(row.submitted_message_id, row.wamid),
  ]);
  const failure_reason = row.failure_reason || (row.status === 'FAILED' ? row.reason : '');
  return {
    id: String(row._id),
    kind: 'MESSAGE' as DeliveryRowKind,
    provider: 'AISENSY',
    created_at: iso(row.created_at),
    updated_at: iso(row.updated_at),
    recipient_name: row.user_name ?? '',
    phone: row.destination,
    campaign: row.campaign,
    template_name: template?.name ?? '',
    template_status: template?.status ?? '',
    template_language: template?.language ?? '',
    category: row.template_category ?? '',
    source: row.retry_of ? 'RETRY' : (SOURCE_BY_EVENT_KEY[row.event_key] ?? 'AUTOMATIC'),
    event_key: row.event_key,
    message_status: String(row.status),
    delivery_status: state,
    verification: verificationOf(state),
    message_id: row.submitted_message_id ?? '',
    wamid: row.wamid ?? '',
    params: row.params ?? [],
    media_url: row.media_url ?? '',
    text: '',
    preview,
    preview_unavailable,
    timeline: isoTimeline(
      timelineOf({
        created_at: row.created_at,
        submitted_at: submitted,
        rejected_reason: row.status === 'FAILED' ? row.reason : '',
        stamps: stampsOf(row),
        events: row.delivery_events ?? [],
      })
    ),
    ...timestamps(row, submitted),
    failure_code: row.failure_code ?? '',
    failure_reason,
    resolved_failure_code: resolveFailureCode(row.failure_code ?? '', failure_reason),
    msg_rate: row.msg_rate ?? 0,
    cost: row.status === 'SENT' ? (row.actual_cost ?? row.msg_rate ?? 0) : 0,
    actual_cost: row.actual_cost ?? null,
    retry_count: row.retry_count ?? 0,
    retry_of: row.retry_of ? String(row.retry_of) : '',
    retries: retries.map((retry) => ({
      id: String(retry._id),
      created_at: iso(retry.created_at),
      delivery_status: messageLogState(retry),
    })),
    initiated_by_id: row.initiated_by_id ?? '',
    initiated_by_name: row.initiated_by_name ?? '',
    last_checked_at: iso(row.last_checked_at),
    check_error: row.check_error ?? '',
    can_refresh: row.status === 'SENT' && Boolean(row.submitted_message_id) && !FINAL_STATES.has(state),
    retry_block: messageRetryBlock(state, row.event_key),
    ...trail,
  };
}

async function recipientDetail(id: string) {
  const row = await WaCampaignRecipientModel.findById(id).lean<WaCampaignRecipientDoc>();
  if (!row) return null;
  const campaign = await WaCampaignModel.findOne({
    campaign_id: row.campaign_id,
  })
    .select('wa_campaign_name template_name template_category msg_rate media buttons created_by')
    .lean();
  const state = recipientState(row);
  const submitted = row.status === 'SENT' ? row.sent_at : null;
  const buttonValues = (campaign?.buttons ?? []).map((button) => ({
    index: button.index,
    value: button.value,
  }));
  const [{ preview, template, preview_unavailable }, trail, names] = await Promise.all([
    previewFor(campaign?.wa_campaign_name ?? '', {
      params: row.template_params ?? [],
      media_url: campaign?.media?.url ?? '',
      button_values: buttonValues,
    }),
    providerTrail(row.submitted_message_id, row.wamid),
    ownerNamesOf([{ owner_user_id: campaign?.created_by }]),
  ]);
  const createdBy = campaign?.created_by ? String(campaign.created_by) : '';
  const failure_reason = row.failure_reason || (row.status === 'FAILED' ? row.reason : '');
  return {
    id: String(row._id),
    kind: 'RECIPIENT' as DeliveryRowKind,
    provider: 'AISENSY',
    created_at: iso(row.created_at),
    updated_at: iso(row.updated_at),
    recipient_name: row.name || row.record_name,
    phone: row.destination,
    campaign: campaign?.wa_campaign_name ?? '',
    template_name: template?.name ?? campaign?.template_name ?? '',
    template_status: template?.status ?? '',
    template_language: template?.language ?? '',
    category: campaign?.template_category ?? '',
    source: 'CAMPAIGN',
    event_key: row.campaign_id,
    message_status: String(row.status),
    delivery_status: state,
    verification: verificationOf(state),
    message_id: row.submitted_message_id ?? '',
    wamid: row.wamid ?? '',
    params: row.template_params ?? [],
    media_url: campaign?.media?.url ?? '',
    text: '',
    preview,
    preview_unavailable,
    timeline: isoTimeline(
      timelineOf({
        created_at: row.created_at,
        submitted_at: submitted,
        rejected_reason: row.status === 'FAILED' && !row.failed_at ? row.reason : '',
        stamps: stampsOf(row),
        events: row.delivery_events ?? [],
      })
    ),
    ...timestamps(row, submitted),
    failure_code: row.failure_code ?? '',
    failure_reason,
    resolved_failure_code: resolveFailureCode(row.failure_code ?? '', failure_reason),
    msg_rate: campaign?.msg_rate ?? 0,
    cost: row.cost ?? 0,
    actual_cost: null,
    retry_count: Math.max(0, (row.attempts ?? 1) - 1),
    retry_of: '',
    retries: [],
    initiated_by_id: createdBy,
    initiated_by_name: names.get(createdBy) ?? '',
    last_checked_at: null,
    check_error: '',
    can_refresh: row.status === 'SENT' && !FINAL_STATES.has(state),
    retry_block: (state === 'FAILED' || state === 'REJECTED' ? 'CAMPAIGN_RECIPIENT' : 'NOT_FAILED') as RetryBlock,
    ...trail,
  };
}

/** The text fields older rows may lack: a lean read skips the model's defaults. */
function textOf(row: IWaCommunication) {
  return {
    destination_name: row.destination_name ?? '',
    campaign_name: row.campaign_name ?? '',
    template_name: row.template_name ?? '',
    trigger: row.trigger ?? '',
    provider_message_id: row.provider_message_id ?? '',
    media_url: row.media_url ?? '',
    text: row.text ?? '',
    error: row.error ?? '',
    initiated_by_id: row.initiated_by_id ?? '',
    initiated_by_name: row.initiated_by_name ?? '',
  };
}

async function communicationDetail(id: string) {
  const found = await WaCommunicationModel.findById(id).lean<IWaCommunication>();
  if (!found) return null;
  const row = { ...found, ...textOf(found) };
  const state = communicationState(row.status);
  const isAisensy = row.provider === 'AISENSY';
  const trail = await providerTrail(isAisensy ? row.provider_message_id : '', '');
  return {
    id: String(row._id),
    kind: 'COMMUNICATION' as DeliveryRowKind,
    provider: row.provider,
    created_at: iso(row.created_at),
    updated_at: iso(row.updated_at),
    recipient_name: row.destination_name,
    phone: row.destination,
    campaign: row.campaign_name,
    template_name: row.template_name,
    template_status: '',
    template_language: '',
    category: '',
    source: row.source,
    event_key: row.trigger,
    message_status: String(row.status),
    delivery_status: state,
    verification: verificationOf(state),
    message_id: row.provider_message_id,
    wamid: '',
    params: [],
    media_url: row.media_url,
    text: row.text,
    preview: null,
    preview_unavailable: 'FREE_TEXT',
    timeline: (row.attempts ?? []).map((attempt) => ({
      state: communicationState(attempt.status),
      at: attempt.at.toISOString(),
      source: 'RECORD',
      detail: attempt.error,
    })),
    submitted_at: null,
    sent_at: iso(row.sent_at),
    delivered_at: null,
    read_at: null,
    replied_at: null,
    failed_at: null,
    expired_at: null,
    failure_code: '',
    failure_reason: row.error,
    resolved_failure_code: resolveFailureCode('', row.error),
    msg_rate: row.estimated_cost ?? 0,
    cost: row.actual_cost ?? row.estimated_cost ?? 0,
    actual_cost: row.actual_cost ?? null,
    retry_count: Math.max(0, (row.attempts?.length ?? 1) - 1),
    retry_of: '',
    retries: [],
    initiated_by_id: row.initiated_by_id,
    initiated_by_name: row.initiated_by_name,
    last_checked_at: null,
    check_error: '',
    can_refresh: false,
    retry_block: (state === 'FAILED' ? 'OTHER_PROVIDER' : 'NOT_FAILED') as RetryBlock,
    ...trail,
  };
}

export type DeliveryDetail = NonNullable<Awaited<ReturnType<typeof messageDetail>>>;

/** One message in full, by the kind and id the log row carries. Null when it no longer exists. */
export function deliveryDetail(kind: DeliveryRowKind, id: string): Promise<DeliveryDetail | null> {
  if (!isValidObjectId(id)) return Promise.resolve(null);
  if (kind === 'RECIPIENT') return recipientDetail(id);
  if (kind === 'COMMUNICATION') return communicationDetail(id);
  return messageDetail(id);
}

/** A message found by AiSensy's or Meta's id, wherever it is kept. */
export async function deliveryByMessageId(messageId: string): Promise<DeliveryDetail | null> {
  const id = messageId.trim();
  if (!id) return null;
  const or = [{ submitted_message_id: id }, { wamid: id }];
  const message = await WaMessageLogModel.findOne({ $or: or }).select('_id').lean();
  if (message) return messageDetail(String(message._id));
  const recipient = await WaCampaignRecipientModel.findOne({ $or: or }).select('_id').lean();
  if (recipient) return recipientDetail(String(recipient._id));
  const communication = await WaCommunicationModel.findOne({
    provider_message_id: id,
  })
    .select('_id')
    .lean();
  return communication ? communicationDetail(String(communication._id)) : null;
}
