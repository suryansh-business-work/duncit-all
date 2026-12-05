import { GraphQLError } from 'graphql';
import { Types, type PipelineStage } from 'mongoose';
import { runTableAggregate, type TableQueryInput } from '@utils/table-query';
import { getWaPricing } from '../waPricing.model';
import { isCrmSource, type FoundSource } from '../contactMap/contactMap.types';
import { maskEmail, maskPhone } from '../crmAudience/crmAudience.contact';
import { isLeadType } from '../crmAudience/crmAudience.types';
import { audienceMemberService, type MemberRef } from '../audienceMember.service';
import { AudienceListModel } from '../audienceList.model';
import { audienceListService } from '../audienceList.service';
import { eventsOf, heatmap, timeline, toEvent, whereAndOnWhat } from './campaignEvent.service';
import { CAMPAIGN_LIMITS } from './campaign.limits';
import { DAY_MS, isSocialChannel, type CampaignChannel } from './campaign.types';
import { CAMPAIGN_TABLE, type CampaignRow, type CampaignStore, type RecipientFilter, type RecipientRow } from './campaignStore';
import { availableChannels, storeOf } from './campaignStores';
import { accountNames } from './campaignNames';
import { MarketingSocialCampaignModel } from './social/socialCampaign.model';

/** Reading campaigns of any channel, and acting on them through their own store. */

const iso = (value: Date | null | undefined): string | null => (value ? value.toISOString() : null);

/** The stages that turn several channels' documents into one stream of rows, and the model they start on. */
function union(channels: readonly CampaignChannel[], match: Record<string, unknown>) {
  const parts = availableChannels(channels).map((channel) => ({
    store: storeOf(channel),
    stages: [...storeOf(channel).stages(channel), ...(Object.keys(match).length > 0 ? [{ $match: match } as PipelineStage] : [])],
  }));
  if (parts.length === 0) return null;
  const [first, ...rest] = parts;
  const joined = rest.map(({ store, stages }) => ({ $unionWith: { coll: store.model.collection.name, pipeline: stages } }) as PipelineStage);
  return { model: first.store.model, stages: [...first.stages, ...joined] };
}

export async function currencySymbol(): Promise<string> {
  return (await getWaPricing()).currency_symbol ?? '₹';
}

function toStats(row: CampaignRow, currency: string) {
  return {
    total: row.total,
    reachable: row.reachable,
    // Nobody is written to by a post.
    pending: isSocialChannel(row.channel) ? 0 : Math.max(0, row.reachable - row.sent - row.failed),
    sent: row.sent,
    delivered: row.delivered,
    opened: row.opened,
    clicked: row.clicked,
    replied: row.replied,
    dismissed: row.dismissed,
    unsubscribed: row.unsubscribed,
    skipped: row.skipped,
    failed: row.failed,
    opens: row.opens,
    clicks: row.clicks,
    machine_opens: row.machine_opens,
    conversions: row.conversions,
    revenue: row.revenue,
    cost: row.cost,
    currency,
  };
}

/** A campaign as every screen shows it. */
export function toCampaign(row: CampaignRow, names: ReadonlyMap<string, string>, currency: string) {
  return {
    id: row.campaign_id,
    channel: row.channel,
    name: row.name,
    description: row.description,
    state: row.state,
    audience: {
      kind: row.audience_kind,
      list_id: row.audience_list_id ? String(row.audience_list_id) : null,
      name: row.audience_name,
      list_kind: row.audience_list_kind,
      list_mode: row.audience_mode,
    },
    scheduled_at: iso(row.scheduled_at),
    started_at: iso(row.started_at),
    sent_at: iso(row.sent_at),
    ends_at: iso(row.ends_at),
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
    created_by: names.get(String(row.created_by ?? '')) ?? '',
    error: row.error ?? null,
    hold_until: iso(row.hold_until),
    hold_reason: row.hold_reason,
    deleted_posts: row.deleted_posts ?? 0,
    stats: toStats(row, currency),
    actions: storeOf(row.channel).actions(row),
  };
}

export const campaignsOf = async (rows: readonly CampaignRow[]) => {
  const [names, currency] = await Promise.all([accountNames(rows.map((row) => row.created_by)), currencySymbol()]);
  return rows.map((row) => toCampaign(row, names, currency));
};

/** Campaign rows matching a filter, newest first: what the dashboard and a person's page read. */
export async function campaignRows(channels: readonly CampaignChannel[], match: Record<string, unknown>, tail: PipelineStage[] = []): Promise<CampaignRow[]> {
  const source = union(channels, match);
  if (!source) return [];
  return [...(await source.model.aggregate<CampaignRow>([...source.stages, { $sort: { created_at: -1 } }, ...tail]))];
}

/** Campaigns with a post taken down on its network that nobody has marked as seen: what the sidebar counts. */
const withNewDeletions = async (): Promise<Record<string, unknown>> => ({
  campaign_id: { $in: await MarketingSocialCampaignModel.distinct('campaign_id', { published: { $elemMatch: { gone_at: { $ne: null }, acknowledged_at: null } } }) },
});

export async function campaignsTable(channels: readonly CampaignChannel[], query?: TableQueryInput | null, listId?: string | null, { deletedOnly = false }: { deletedOnly?: boolean } = {}) {
  const nothing = { rows: [], total: 0, page: 1, page_size: 25 };
  if (listId && !Types.ObjectId.isValid(listId)) return nothing;
  const match = {
    ...(listId ? { audience_list_id: new Types.ObjectId(listId) } : {}),
    ...(deletedOnly ? await withNewDeletions() : {}),
  };
  const source = union(deletedOnly ? channels.filter(isSocialChannel) : channels, match);
  if (!source) return nothing;
  const { docs, ...page } = await runTableAggregate<CampaignRow>(source.model, source.stages, query, CAMPAIGN_TABLE);
  return { rows: await campaignsOf(docs), ...page };
}

async function rowOf(channel: CampaignChannel, campaignId: string): Promise<CampaignRow> {
  const [row] = await campaignRows([channel], { campaign_id: campaignId });
  if (!row) throw new GraphQLError('Campaign not found', { extensions: { code: 'NOT_FOUND' } });
  return row;
}

export async function campaign(channel: CampaignChannel, campaignId: string) {
  const [one] = await campaignsOf([await rowOf(channel, campaignId)]);
  return one;
}

/** An hour is enough for a campaign still young; after a few days its story is told by the day. */
const HOURLY_FOR_MS = 4 * DAY_MS;

export async function campaignDetail(channel: CampaignChannel, campaignId: string) {
  const row = await rowOf(channel, campaignId);
  const unit = row.started_at && Date.now() - row.started_at.getTime() > HOURLY_FOR_MS ? 'day' : 'hour';
  const match = { campaign_id: campaignId };
  const [[summary], parts, points, where, hours] = await Promise.all([
    campaignsOf([row]),
    storeOf(channel).detail(campaignId),
    timeline(match, unit),
    whereAndOnWhat(campaignId),
    heatmap(match),
  ]);
  const { audience, skips, links, content } = parts;
  return {
    campaign: summary,
    audience,
    skips,
    links: links.map((link) => ({ ...link, last_at: iso(link.last_at) })),
    timeline_unit: unit.toUpperCase(),
    timeline: points,
    where,
    heatmap: hours,
    ...content,
  };
}

export const maskedAddress = (address: string): string => (address.includes('@') ? maskEmail(address) : maskPhone(address));

/** Whether an address is a lead's: of a lead, or found on one for somebody who is not. */
export const isLeadAddress = (personType: string, foundSource?: FoundSource | null): boolean => isLeadType(personType) || Boolean(foundSource && isCrmSource(foundSource));

/** One person's row as it is shown: a lead's address is hidden from a seat that cannot read the CRM. */
export const toRecipient = (row: RecipientRow, hide: boolean) => ({
  ...row,
  address: hide && isLeadAddress(row.person_type, row.found_source) ? maskedAddress(row.address) : row.address,
  reason_code: row.reason_code || null,
  sent_at: iso(row.sent_at),
  delivered_at: iso(row.delivered_at),
  opened_at: iso(row.opened_at),
  clicked_at: iso(row.clicked_at),
  replied_at: iso(row.replied_at),
  dismissed_at: iso(row.dismissed_at),
  unsubscribed_at: iso(row.unsubscribed_at),
  created_at: row.created_at.toISOString(),
});

function recipientsOf(store: CampaignStore) {
  if (!store.recipients) throw new GraphQLError('A social post has no list of recipients', { extensions: { code: 'BAD_USER_INPUT' } });
  return store.recipients;
}

const matchOf = (store: CampaignStore, campaignId: string, which: RecipientFilter) => ({ campaign_id: campaignId, ...recipientsOf(store).filter(which) });

export async function recipientsTable(channel: CampaignChannel, campaignId: string, which: RecipientFilter, query: TableQueryInput | null | undefined, hide: boolean) {
  const store = storeOf(channel);
  const { rows, ...page } = await recipientsOf(store).page(matchOf(store, campaignId, which), query, hide);
  return { rows: rows.map((row) => toRecipient(row, hide)), ...page };
}

export async function recipient(channel: CampaignChannel, campaignId: string, id: string, hide: boolean) {
  const row = await recipientsOf(storeOf(channel)).byId(id);
  if (row?.campaign_id !== campaignId) throw new GraphQLError('That person is not in this campaign', { extensions: { code: 'NOT_FOUND' } });
  const events = await eventsOf(new Types.ObjectId(row.id));
  return { recipient: toRecipient(row, hide), events: events.map(toEvent) };
}

type Cell = string | number | Date | null;

/** RFC 4180: every field quoted and its quotes doubled. A formula a spreadsheet would run is made text. */
const cell = (value: Cell): string => {
  const raw = value instanceof Date ? value.toISOString() : String(value ?? '');
  const text = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${text.replaceAll('"', '""')}"`;
};

const CSV: readonly [string, (row: RecipientRow, hide: boolean) => Cell][] = [
  ['Name', (row) => row.name],
  ['Type', (row) => row.person_type],
  ['Address', (row, hide) => toRecipient(row, hide).address],
  ['Status', (row) => row.status],
  ['Left out because', (row) => row.reason_code],
  ['Reason', (row) => row.reason],
  ['Sent', (row) => row.sent_at],
  ['Delivered', (row) => row.delivered_at],
  ['Opened', (row) => row.opened_at],
  ['Opens', (row) => row.open_count],
  ['Clicked', (row) => row.clicked_at],
  ['Clicks', (row) => row.click_count],
  ['Replied', (row) => row.replied_at],
  ['Unsubscribed', (row) => row.unsubscribed_at],
  ['Conversions', (row) => row.conversions],
  ['Revenue', (row) => row.revenue],
];

/** Everybody, not the page a table shows: paging a large campaign through a browser to make one file is hundreds of round trips. */
export async function recipientsCsv(channel: CampaignChannel, campaignId: string, which: RecipientFilter, hide: boolean): Promise<string> {
  const store = storeOf(channel);
  const rows = await recipientsOf(store).all(matchOf(store, campaignId, which));
  return [CSV.map(([title]) => cell(title)), ...rows.map((row) => CSV.map(([, read]) => cell(read(row, hide))))].map((cells) => cells.join(',')).join('\n');
}

/** A fixed audience out of the people of a campaign: whoever opened, clicked, or did not. */
export async function audienceFromCampaign(channel: CampaignChannel, campaignId: string, which: RecipientFilter, name: string, owner: { id: string; name: string }) {
  const store = storeOf(channel);
  const title = name.trim();
  if (title.length < CAMPAIGN_LIMITS.audienceNameMin) {
    throw new GraphQLError(`Give the audience a name of at least ${CAMPAIGN_LIMITS.audienceNameMin} characters`, { extensions: { code: 'BAD_USER_INPUT', field: 'name' } });
  }
  const rows = await recipientsOf(store).all(matchOf(store, campaignId, which));
  const members = rows.flatMap(({ person_type, person_id }) => (person_id && (person_type === 'USER' || isLeadType(person_type)) ? [{ person_type, person_id }] : []));
  const leads = members.filter((row) => isLeadType(row.person_type));
  // One list holds accounts or leads, never both: whichever this campaign was mostly for.
  const kept = leads.length * 2 > members.length ? leads : members.filter((row) => row.person_type === 'USER');
  if (kept.length === 0) throw new GraphQLError('Nobody in this campaign fits that', { extensions: { code: 'BAD_USER_INPUT' } });
  const kind = isLeadType(kept[0].person_type) ? 'CRM' : 'IN_APP';
  const from = await campaign(channel, campaignId);
  const doc = await AudienceListModel.create({
    kind,
    mode: 'FIXED',
    name: title,
    description: from.name,
    owner: owner.name,
    owner_user_id: new Types.ObjectId(owner.id),
    lead_types: kind === 'CRM' ? [...new Set(kept.map((row) => row.person_type))] : [],
    members_synced_at: new Date(),
    created_by: new Types.ObjectId(owner.id),
  });
  const refs = kept.map((row) => ({ entity_type: row.person_type, entity_id: new Types.ObjectId(row.person_id) })) as MemberRef[];
  await audienceMemberService.add(doc._id, refs);
  return audienceListService.get(String(doc._id));
}
