import { Types, type PipelineStage } from 'mongoose';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { resolveFailureCode } from '@modules/platform/whatsapp/delivery/delivery.failures';
import { CAMPAIGN_COST } from '../../waCampaign.cost';
import { WaCampaignModel } from '../../waCampaign.model';
import { WaCampaignRecipientModel, type WaCampaignRecipientDoc } from '../../waCampaignRecipient.model';
import { clicksByLink } from '../campaignEvent.service';
import { cancelMessages, pauseMessages, removeMessages, resumeMessages } from '../campaignMessages';
import { MESSAGE_ROW, messageActions, paired, zero, type CampaignDetailParts, type CampaignStore, type PersonKeys, type RecipientFilter, type RecipientPage, type RecipientRow, type RecipientSource } from '../campaignStore';
import { whatsappEngine } from './whatsapp.engine';
import { launchWhatsappCampaign, retryWhatsappCampaign, whatsappAudience, whatsappCampaignById } from './whatsapp.service';

/** WhatsApp campaigns, read and acted on as campaigns. */

const AUDIENCE_KINDS = [
  ['ALL_USERS', 'ALL_USERS'],
  ['SPECIFIC_USERS', 'PEOPLE'],
  ['MANUAL_NUMBERS', 'NUMBERS'],
] as const;

const STAGES: PipelineStage[] = [
  {
    $project: {
      ...MESSAGE_ROW,
      channel: { $literal: 'WHATSAPP' },
      audience_kind: paired('$audience', AUDIENCE_KINDS, 'LIST'),
      created_by: { $cond: [{ $ifNull: ['$created_by', false] }, { $toString: '$created_by' }, null] },
      sent: zero('sent_count'),
      delivered: zero('delivered_count'),
      opened: zero('read_count'),
      clicked: zero('unique_click_count'),
      replied: zero('replied_count'),
      failed: zero('failed_count'),
      opens: zero('read_count'),
      cost: { $round: [CAMPAIGN_COST, 2] },
    },
  },
];

const toRow = (doc: WaCampaignRecipientDoc): RecipientRow => ({
  id: String(doc._id),
  campaign_id: doc.campaign_id,
  // Rows from before the engine say who they were by their account or lead alone.
  person_type: doc.person_type ?? doc.lead_type ?? (doc.user_id ? 'USER' : 'CONTACT'),
  person_id: String(doc.person_id ?? doc.lead_id ?? doc.user_id ?? '') || null,
  name: doc.name,
  address: doc.destination,
  found_via: doc.found_via ?? null,
  found_source: doc.found_source ?? null,
  status: doc.status,
  reason_code: doc.reason_code ?? '',
  reason: doc.reason,
  sent_at: doc.sent_at ?? (doc.status === 'SENT' ? doc.created_at : null),
  delivered_at: doc.delivered_at ?? null,
  opened_at: doc.read_at ?? null,
  open_count: doc.read_at ? 1 : 0,
  clicked_at: doc.clicked_at ?? null,
  click_count: doc.click_count ?? 0,
  replied_at: doc.replied_at ?? null,
  dismissed_at: null,
  unsubscribed_at: doc.unsubscribed_at ?? null,
  conversions: doc.conversions ?? 0,
  revenue: doc.revenue ?? 0,
  cost: doc.cost ?? 0,
  created_at: doc.created_at,
});

const done = { $ne: null };
const FILTERS: Readonly<Record<RecipientFilter, Record<string, unknown>>> = {
  ALL: {},
  PENDING: { status: { $in: ['PENDING', 'SENDING'] } },
  SENT: { status: 'SENT' },
  DELIVERED: { delivered_at: done },
  OPENED: { read_at: done },
  NOT_OPENED: { status: 'SENT', read_at: null },
  CLICKED: { clicked_at: done },
  NOT_CLICKED: { status: 'SENT', clicked_at: null },
  REPLIED: { replied_at: done },
  UNSUBSCRIBED: { unsubscribed_at: done },
  DISMISSED: { _id: { $in: [] } },
  CONVERTED: { conversions: { $gt: 0 } },
  SKIPPED: { status: 'SKIPPED' },
  FAILED: { status: 'FAILED' },
};

/** Sorting, searching and filtering the people of a campaign. */
export const WHATSAPP_RECIPIENTS_TABLE: TableEntityConfig = {
  searchFields: ['name', 'destination', 'reason'],
  sortFields: {
    name: 'name',
    address: 'destination',
    person_type: 'person_type',
    status: 'status',
    reason_code: 'reason_code',
    sent_at: 'sent_at',
    delivered_at: 'delivered_at',
    opened_at: 'read_at',
    clicked_at: 'clicked_at',
    click_count: 'click_count',
    replied_at: 'replied_at',
    unsubscribed_at: 'unsubscribed_at',
    conversions: 'conversions',
    revenue: 'revenue',
  },
  filterFields: {
    name: { type: 'string' },
    person_type: { type: 'enum' },
    status: { type: 'enum' },
    reason_code: { type: 'enum' },
    sent_at: { type: 'date' },
    delivered_at: { type: 'date' },
    opened_at: { path: 'read_at', type: 'date' },
    clicked_at: { type: 'date' },
    click_count: { type: 'number' },
    replied_at: { type: 'date' },
    unsubscribed_at: { type: 'date' },
    conversions: { type: 'number' },
    revenue: { type: 'number' },
  },
  defaultSort: { sent_at: -1 },
};

/** The same for a seat that does not see a lead's number: it cannot be looked up or ordered by one either. */
const MASKED_TABLE: TableEntityConfig = {
  ...WHATSAPP_RECIPIENTS_TABLE,
  searchFields: ['name', 'reason'],
  sortFields: Object.fromEntries(Object.entries(WHATSAPP_RECIPIENTS_TABLE.sortFields).filter(([field]) => field !== 'address')),
};

async function page(match: Record<string, unknown>, query: TableQueryInput | null | undefined, masked: boolean): Promise<RecipientPage> {
  const { docs, ...rest } = await runTableQuery<WaCampaignRecipientDoc>(WaCampaignRecipientModel as never, match, query ?? undefined, masked ? MASKED_TABLE : WHATSAPP_RECIPIENTS_TABLE);
  return { rows: docs.map(toRow), ...rest };
}

async function ofPerson(person: PersonKeys): Promise<RecipientRow[]> {
  const ways: Record<string, unknown>[] = [];
  if (Types.ObjectId.isValid(person.id)) {
    const id = new Types.ObjectId(person.id);
    ways.push({ person_type: person.type, person_id: id }, person.type === 'USER' ? { user_id: id } : { lead_type: person.type, lead_id: id });
  }
  if (person.numbers.length > 0) ways.push({ destination: { $in: person.numbers } });
  if (ways.length === 0) return [];
  const docs = await WaCampaignRecipientModel.find({ $or: ways }).sort({ created_at: -1 }).limit(500).lean<WaCampaignRecipientDoc[]>();
  return docs.map(toRow);
}

export const whatsappRecipients: RecipientSource = {
  filter: (which) => FILTERS[which],
  page,
  all: async (match) => (await WaCampaignRecipientModel.find(match).sort({ _id: 1 }).lean<WaCampaignRecipientDoc[]>()).map(toRow),
  byId: async (id) => {
    const doc = Types.ObjectId.isValid(id) ? await WaCampaignRecipientModel.findById(id).lean<WaCampaignRecipientDoc>() : null;
    return doc ? toRow(doc) : null;
  },
  hasLeads: async (campaign_id) => Boolean(await WaCampaignRecipientModel.exists({ campaign_id, lead_id: { $ne: null } })),
  ofPerson,
};

interface FailureCount {
  code: string;
  reason: string;
  count: number;
}

/** Why its messages failed, one line for each known code or, without one, each wording. */
async function failuresOf(campaign_id: string): Promise<FailureCount[]> {
  const groups = await WaCampaignRecipientModel.aggregate<{ _id: { code?: string; reason?: string }; count: number }>([
    { $match: { campaign_id, status: 'FAILED' } },
    { $group: { _id: { code: '$failure_code', reason: '$reason' }, count: { $sum: 1 } } },
    { $sort: { count: -1, '_id.reason': 1 } },
  ]);
  const lines = new Map<string, FailureCount>();
  for (const { _id, count } of groups) {
    const reason = _id.reason ?? '';
    const code = resolveFailureCode(_id.code ?? '', reason);
    const line = lines.get(code || reason) ?? { code, reason, count: 0 };
    lines.set(code || reason, { ...line, count: line.count + count });
  }
  const failures = [...lines.values()];
  failures.sort((one, other) => other.count - one.count);
  return failures;
}

async function detail(campaignId: string): Promise<CampaignDetailParts> {
  const doc = await whatsappCampaignById(campaignId);
  const [clicks, failures] = await Promise.all([clicksByLink(campaignId), failuresOf(campaignId)]);
  const links = (doc.tracked_links ?? []).map((link, index) => {
    const seen = clicks.get(index);
    return { index, url: link.url, kind: link.kind, clicks: link.click_count, people: seen?.people ?? 0, last_at: seen?.last_at ?? null };
  });
  return {
    audience: doc.audience_snapshot,
    skips: doc.check?.skips.map(({ reason, count }) => ({ reason, count })) ?? [],
    links,
    content: {
      whatsapp: {
        wa_campaign_name: doc.wa_campaign_name,
        template_name: doc.template_name,
        template_category: doc.template_category,
        template_params: doc.template_params,
        include_unnamed: doc.include_unnamed,
        media: doc.media?.url ? { url: doc.media.url, filename: doc.media.filename ?? '' } : null,
        buttons: doc.buttons.map(({ index, value, url }) => ({ index, value: value ?? '', url: url ?? '' })),
        msg_rate: doc.msg_rate,
        wallet_before: doc.wallet_before ?? null,
        billed_cost: doc.billed_cost ?? null,
        billed_messages: doc.billed_messages,
        billed_at: doc.billed_at?.toISOString() ?? null,
        failures,
        repeat_every_days: doc.repeat_every_days,
        series_id: doc.series_id,
        ignore_quiet: doc.ignore_quiet ?? false,
        // Whether AiSensy can be asked what happened to the messages, and how that went.
        tracked: Boolean(doc.aisensy_campaign_id),
        synced_at: doc.synced_at?.toISOString() ?? null,
        sync_error: doc.sync_error ?? '',
        audience: whatsappAudience(doc),
        people: doc.user_ids.map(String),
        numbers: doc.contacts.map(({ name, extension, number }) => ({ name, extension, number })),
      },
    },
  };
}

export const whatsappStore: CampaignStore = {
  channels: ['WHATSAPP'],
  model: WaCampaignModel as never,
  stages: () => STAGES,
  detail,
  recipients: whatsappRecipients,
  async listIds(campaignId) {
    const { list_id, exclude_list_ids } = whatsappAudience(await whatsappCampaignById(campaignId));
    return [...(list_id ? [list_id] : []), ...exclude_list_ids];
  },
  actions: messageActions,
  launch: async (campaignId, at) => {
    await launchWhatsappCampaign(campaignId, at);
  },
  pause: (campaignId) => pauseMessages(whatsappEngine, campaignId),
  resume: (campaignId) => resumeMessages(whatsappEngine, campaignId),
  cancel: (campaignId) => cancelMessages(whatsappEngine, campaignId),
  retry: async (campaignId) => {
    await retryWhatsappCampaign(await whatsappCampaignById(campaignId));
  },
  remove: (campaignId) => removeMessages(whatsappEngine, campaignId),
};
