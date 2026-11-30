import { Types, type PipelineStage } from 'mongoose';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { clicksByLink } from '../campaignEvent.service';
import { cancelMessages, pauseMessages, resumeMessages } from '../campaignMessages';
import { APP_CHANNELS, type CampaignChannel, type CampaignDevice } from '../campaign.types';
import {
  MESSAGE_ROW,
  messageActions,
  NONE,
  zero,
  type CampaignAction,
  type CampaignDetailParts,
  type CampaignRow,
  type CampaignStore,
  type PersonKeys,
  type RecipientFilter,
  type RecipientPage,
  type RecipientRow,
  type RecipientSource,
} from '../campaignStore';
import { AppCampaignModel, type AppCampaignDoc } from './appCampaign.model';
import { AppRecipientModel, type AppRecipientDoc } from './appCampaignRecipient.model';
import { appEngine } from './app.engine';
import { pastItemsOf } from './app.history';
import { audienceOf } from './app.plan';
import { appCampaignById, endAppCampaign, launchAppCampaign, removeAppCampaign, retryNotification } from './app.service';

/** App campaigns, read and acted on as campaigns. */

const ROW: PipelineStage = {
  $project: {
    ...MESSAGE_ROW,
    channel: 1,
    audience_kind: { $cond: [{ $eq: ['$audience', 'ALL_USERS'] }, 'ALL_USERS', 'LIST'] },
    started_at: 1,
    ends_at: 1,
    total: { $ifNull: ['$check.total', 0] },
    reachable: { $ifNull: ['$check.reachable', 0] },
    sent: zero('sent_count'),
    delivered: zero('delivered_count'),
    opened: zero('opened_count'),
    clicked: zero('unique_click_count'),
    replied: NONE,
    dismissed: zero('dismissed_count'),
    unsubscribed: NONE,
    failed: zero('failed_count'),
    opens: zero('open_count'),
    cost: NONE,
  },
};

const stages = (channel: CampaignChannel): PipelineStage[] => [{ $match: { channel } }, ROW];

/** A row as every channel shows it, and the devices that took the push. */
export interface AppRecipientRow extends RecipientRow {
  push_devices: CampaignDevice[];
}

const toRow = (doc: AppRecipientDoc): AppRecipientRow => ({
  id: String(doc._id),
  campaign_id: doc.campaign_id,
  channel: doc.channel,
  person_type: doc.person_type,
  person_id: doc.person_id ? String(doc.person_id) : null,
  name: doc.name,
  // It reaches an account, which has no address to show.
  address: '',
  status: doc.status,
  reason_code: doc.reason_code,
  reason: doc.reason,
  sent_at: doc.sent_at,
  delivered_at: doc.delivered_at,
  opened_at: doc.opened_at,
  open_count: doc.open_count,
  clicked_at: doc.clicked_at,
  click_count: doc.click_count,
  replied_at: null,
  dismissed_at: doc.dismissed_at,
  unsubscribed_at: null,
  conversions: doc.conversions,
  revenue: doc.revenue,
  cost: 0,
  created_at: doc.created_at,
  push_devices: doc.push_devices,
});

const done = { $ne: null };
const nobody = { _id: { $in: [] } };
const FILTERS: Readonly<Record<RecipientFilter, Record<string, unknown>>> = {
  ALL: {},
  PENDING: { status: { $in: ['PENDING', 'SENDING'] } },
  SENT: { status: 'SENT' },
  DELIVERED: { delivered_at: done },
  OPENED: { opened_at: done },
  NOT_OPENED: { status: 'SENT', opened_at: null },
  CLICKED: { clicked_at: done },
  NOT_CLICKED: { status: 'SENT', clicked_at: null },
  REPLIED: nobody,
  UNSUBSCRIBED: nobody,
  DISMISSED: { dismissed_at: done },
  CONVERTED: { conversions: { $gt: 0 } },
  SKIPPED: { status: 'SKIPPED' },
  FAILED: { status: 'FAILED' },
};

export const APP_RECIPIENTS_TABLE: TableEntityConfig = {
  searchFields: ['name'],
  sortFields: {
    name: 'name',
    person_type: 'person_type',
    status: 'status',
    reason_code: 'reason_code',
    sent_at: 'sent_at',
    delivered_at: 'delivered_at',
    opened_at: 'opened_at',
    open_count: 'open_count',
    clicked_at: 'clicked_at',
    click_count: 'click_count',
    dismissed_at: 'dismissed_at',
    conversions: 'conversions',
    revenue: 'revenue',
  },
  filterFields: {
    name: { type: 'string' },
    person_type: { type: 'enum' },
    status: { type: 'enum' },
    reason_code: { type: 'enum' },
    push_devices: { type: 'enum' },
    sent_at: { type: 'date' },
    delivered_at: { type: 'date' },
    opened_at: { type: 'date' },
    open_count: { type: 'number' },
    clicked_at: { type: 'date' },
    click_count: { type: 'number' },
    dismissed_at: { type: 'date' },
    conversions: { type: 'number' },
    revenue: { type: 'number' },
  },
  defaultSort: { sent_at: -1 },
};

async function page(match: Record<string, unknown>, query: TableQueryInput | null | undefined): Promise<RecipientPage> {
  const { docs, ...rest } = await runTableQuery<AppRecipientDoc>(AppRecipientModel as never, match, query ?? undefined, APP_RECIPIENTS_TABLE);
  return { rows: docs.map(toRow), ...rest };
}

async function ofPerson({ type, id, user_id }: PersonKeys): Promise<RecipientRow[]> {
  const ways: Record<string, unknown>[] = [];
  if (Types.ObjectId.isValid(id)) ways.push({ person_type: type, person_id: new Types.ObjectId(id) });
  if (user_id) ways.push({ user_id: new Types.ObjectId(user_id) });
  const docs = ways.length > 0 ? await AppRecipientModel.find({ $or: ways }).sort({ created_at: -1 }).limit(500).lean<AppRecipientDoc[]>() : [];
  return [...docs.map(toRow), ...(user_id ? await pastItemsOf(user_id) : [])];
}

export const appRecipients: RecipientSource = {
  filter: (which) => FILTERS[which],
  page,
  all: async (match) => (await AppRecipientModel.find(match).sort({ _id: 1 }).lean<AppRecipientDoc[]>()).map(toRow),
  byId: async (id) => {
    const doc = Types.ObjectId.isValid(id) ? await AppRecipientModel.findById(id).lean<AppRecipientDoc>() : null;
    return doc ? toRow(doc) : null;
  },
  // A list holds accounts or leads, never both, and what it held is kept with the campaign.
  hasLeads: async (campaign_id) => Boolean(await AppCampaignModel.exists({ campaign_id, 'audience_snapshot.kind': 'CRM' })),
  ofPerson,
};

const iso = (value: Date | null): string | null => (value ? value.toISOString() : null);
const idOf = (value: Types.ObjectId | null): string | null => (value ? String(value) : null);

/** Its own content, under the name its GraphQL field has. */
const contentOf = (doc: AppCampaignDoc) => ({
  app: {
    channel: doc.channel,
    devices: doc.devices,
    notification: doc.content.notification,
    popup: doc.content.popup,
    status: doc.content.status,
    ends_at: iso(doc.ends_at),
    open_ended: doc.open_ended,
    ignore_quiet: doc.ignore_quiet,
    audience: audienceOf(doc),
    notification_id: idOf(doc.refs.notification_id),
    popup_id: idOf(doc.refs.popup_id),
    status_id: idOf(doc.refs.status_id),
    push_delivered: doc.push_delivered,
    push_failed: doc.push_failed,
  },
});

async function detail(campaignId: string): Promise<CampaignDetailParts> {
  const doc = await appCampaignById(campaignId);
  const clicks = await clicksByLink(campaignId);
  return {
    audience: doc.audience_snapshot,
    skips: doc.check?.skips.map(({ reason, count }) => ({ reason, count })) ?? [],
    links: doc.links.map(({ url, kind }, index) => {
      const seen = clicks.get(index);
      // It has one link at most, so every click is that link's.
      return { index, url, kind, clicks: doc.click_count, people: seen?.people ?? 0, last_at: seen?.last_at ?? null };
    }),
    content: contentOf(doc),
  };
}

/** A notification is sent like a message. A popup or a status is prepared, shown and ended. */
function actions(row: CampaignRow): CampaignAction[] {
  if (row.channel === 'NOTIFICATION') return messageActions(row);
  if (row.state === 'SENDING') return ['CANCEL', 'DUPLICATE'];
  return row.state === 'LIVE' ? ['END', 'DUPLICATE'] : messageActions(row);
}

export const appStore: CampaignStore = {
  channels: APP_CHANNELS,
  model: AppCampaignModel as never,
  stages,
  detail,
  recipients: appRecipients,
  async listIds(campaignId) {
    const { list_id, exclude_list_ids } = audienceOf(await appCampaignById(campaignId));
    return [...(list_id ? [list_id] : []), ...exclude_list_ids];
  },
  actions,
  launch: launchAppCampaign,
  pause: (campaignId) => pauseMessages(appEngine, campaignId),
  resume: (campaignId) => resumeMessages(appEngine, campaignId),
  cancel: (campaignId) => cancelMessages(appEngine, campaignId),
  retry: retryNotification,
  end: endAppCampaign,
  remove: removeAppCampaign,
};
