import type { PipelineStage } from 'mongoose';
import { Types } from 'mongoose';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { EmailCampaignRecipientModel, type EmailCampaignRecipientDoc } from '../../emailCampaignRecipient.model';
import { MarketingCampaignModel } from '../../marketing.model';
import { clicksByLink } from '../campaignEvent.service';
import { cancelMessages, pauseMessages, removeMessages, resumeMessages } from '../campaignMessages';
import { CAMPAIGN_ENGINE } from '../campaign.types';
import { MESSAGE_ROW, messageActions, NONE, zero, type CampaignDetailParts, type CampaignStore, type PersonKeys, type RecipientFilter, type RecipientPage, type RecipientRow, type RecipientSource } from '../campaignStore';
import { emailEngine } from './email.engine';
import { audienceInputOf, emailCampaignById, launchEmailCampaign, retryEmail } from './email.service';

/** Email campaigns, read and acted on as campaigns. */

/** This engine's own figure, or the older campaign's nearest one. */
const own = (field: string, older: unknown) => ({ $cond: [{ $eq: ['$engine', CAMPAIGN_ENGINE] }, `$${field}`, older] });

const AUDIENCE_KIND = {
  $switch: {
    branches: [
      { case: { $eq: ['$audience', 'ALL_USERS'] }, then: 'ALL_USERS' },
      { case: { $eq: ['$audience', 'NEWSLETTER_SUBSCRIBERS'] }, then: 'SUBSCRIBERS' },
    ],
    default: 'LIST',
  },
};

const STAGES: PipelineStage[] = [
  {
    $project: {
      ...MESSAGE_ROW,
      channel: { $literal: 'EMAIL' },
      audience_kind: AUDIENCE_KIND,
      sent: own('sent_count', { $ifNull: ['$delivery.accepted', 0] }),
      delivered: own('sent_count', { $ifNull: ['$delivery.accepted', 0] }),
      opened: own('unique_open_count', '$open_count'),
      clicked: own('unique_click_count', '$click_count'),
      replied: NONE,
      failed: own('failed_count', { $ifNull: ['$delivery.rejected', 0] }),
      opens: zero('open_count'),
      machine_opens: zero('machine_open_count'),
      cost: NONE,
    },
  },
];

const toRow = (doc: EmailCampaignRecipientDoc): RecipientRow => ({
  id: String(doc._id),
  campaign_id: doc.campaign_id,
  person_type: doc.person_type,
  person_id: doc.person_id ? String(doc.person_id) : null,
  name: doc.name,
  address: doc.email,
  status: doc.status,
  reason_code: doc.reason_code,
  reason: doc.reason,
  sent_at: doc.sent_at,
  delivered_at: doc.sent_at,
  opened_at: doc.opened_at,
  open_count: doc.open_count,
  clicked_at: doc.clicked_at,
  click_count: doc.click_count,
  replied_at: null,
  dismissed_at: null,
  unsubscribed_at: doc.unsubscribed_at,
  conversions: doc.conversions,
  revenue: doc.revenue,
  cost: 0,
  created_at: doc.created_at,
});

const done = { $ne: null };
const FILTERS: Readonly<Record<RecipientFilter, Record<string, unknown>>> = {
  ALL: {},
  PENDING: { status: { $in: ['PENDING', 'SENDING'] } },
  SENT: { status: 'SENT' },
  DELIVERED: { status: 'SENT' },
  OPENED: { opened_at: done },
  NOT_OPENED: { status: 'SENT', opened_at: null },
  CLICKED: { clicked_at: done },
  NOT_CLICKED: { status: 'SENT', clicked_at: null },
  REPLIED: { _id: { $in: [] } },
  UNSUBSCRIBED: { unsubscribed_at: done },
  DISMISSED: { _id: { $in: [] } },
  CONVERTED: { conversions: { $gt: 0 } },
  SKIPPED: { status: 'SKIPPED' },
  FAILED: { status: 'FAILED' },
};

/** Sorting, searching and filtering the people of a campaign. */
export const EMAIL_RECIPIENTS_TABLE: TableEntityConfig = {
  searchFields: ['name', 'email'],
  sortFields: {
    name: 'name',
    address: 'email',
    person_type: 'person_type',
    status: 'status',
    reason_code: 'reason_code',
    sent_at: 'sent_at',
    opened_at: 'opened_at',
    open_count: 'open_count',
    clicked_at: 'clicked_at',
    click_count: 'click_count',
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
    opened_at: { type: 'date' },
    open_count: { type: 'number' },
    clicked_at: { type: 'date' },
    click_count: { type: 'number' },
    unsubscribed_at: { type: 'date' },
    conversions: { type: 'number' },
    revenue: { type: 'number' },
  },
  defaultSort: { sent_at: -1 },
};

/** The same for a seat that does not see a lead's address: it cannot be looked up or ordered by one either. */
const MASKED_TABLE: TableEntityConfig = {
  ...EMAIL_RECIPIENTS_TABLE,
  searchFields: ['name'],
  sortFields: Object.fromEntries(Object.entries(EMAIL_RECIPIENTS_TABLE.sortFields).filter(([field]) => field !== 'address')),
};

async function page(match: Record<string, unknown>, query: TableQueryInput | null | undefined, masked: boolean): Promise<RecipientPage> {
  const { docs, ...rest } = await runTableQuery<EmailCampaignRecipientDoc>(EmailCampaignRecipientModel as never, match, query ?? undefined, masked ? MASKED_TABLE : EMAIL_RECIPIENTS_TABLE);
  return { rows: docs.map(toRow), ...rest };
}

async function ofPerson(person: PersonKeys): Promise<RecipientRow[]> {
  const ways: Record<string, unknown>[] = [];
  if (Types.ObjectId.isValid(person.id)) ways.push({ person_type: person.type, person_id: new Types.ObjectId(person.id) });
  if (person.emails.length > 0) ways.push({ email: { $in: person.emails } });
  if (ways.length === 0) return [];
  const docs = await EmailCampaignRecipientModel.find({ $or: ways }).sort({ created_at: -1 }).limit(500).lean<EmailCampaignRecipientDoc[]>();
  return docs.map(toRow);
}

export const emailRecipients: RecipientSource = {
  filter: (which) => FILTERS[which],
  page,
  all: async (match) => (await EmailCampaignRecipientModel.find(match).sort({ _id: 1 }).lean<EmailCampaignRecipientDoc[]>()).map(toRow),
  byId: async (id) => {
    const doc = Types.ObjectId.isValid(id) ? await EmailCampaignRecipientModel.findById(id).lean<EmailCampaignRecipientDoc>() : null;
    return doc ? toRow(doc) : null;
  },
  hasLeads: async (campaign_id) => Boolean(await EmailCampaignRecipientModel.exists({ campaign_id, lead_id: { $ne: null } })),
  ofPerson,
};

async function detail(campaignId: string): Promise<CampaignDetailParts> {
  const doc = await emailCampaignById(campaignId);
  const clicks = await clicksByLink(campaignId);
  const links = doc.tracked_links.map((link, index) => {
    const seen = clicks.get(index);
    return { index, url: link.url, kind: link.kind, clicks: link.click_count, people: seen?.people ?? 0, last_at: seen?.last_at ?? null };
  });
  return {
    audience: doc.audience_snapshot,
    skips: doc.check?.skips.map(({ reason, count }) => ({ reason, count })) ?? [],
    links,
    content: {
      email: {
        subject: doc.subject,
        preheader: doc.preheader,
        reply_to: doc.reply_to,
        body_mode: doc.body_mode,
        body: doc.body || doc.mjml,
        html: doc.rendered_html ?? '',
        ignore_quiet: doc.ignore_quiet,
        audience: audienceInputOf(doc),
      },
    },
  };
}

export const emailStore: CampaignStore = {
  channels: ['EMAIL'],
  model: MarketingCampaignModel as never,
  stages: () => STAGES,
  detail,
  recipients: emailRecipients,
  async listIds(campaignId) {
    const { list_id, exclude_list_ids } = audienceInputOf(await emailCampaignById(campaignId));
    return [...(list_id ? [list_id] : []), ...exclude_list_ids];
  },
  actions: messageActions,
  launch: async (campaignId, at) => {
    await launchEmailCampaign(campaignId, at);
  },
  pause: (campaignId) => pauseMessages(emailEngine, campaignId),
  resume: (campaignId) => resumeMessages(emailEngine, campaignId),
  cancel: (campaignId) => cancelMessages(emailEngine, campaignId),
  retry: async (campaignId) => {
    await retryEmail(await emailCampaignById(campaignId));
  },
  remove: (campaignId) => removeMessages(emailEngine, campaignId),
};
