import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { clampPage, type TableQueryInput } from '@utils/table-query';
import { crmAudienceService } from '../crmAudience/crmAudience.service';
import type { AudienceLeadType } from '../crmAudience/crmAudience.types';
import { eventsOf, toEvent } from './campaignEvent.service';
import { accountsBehind, accountsByIds, leadsAsPeople, type CampaignPerson } from './campaignPeople';
import { campaignRows, campaignsOf, toRecipient } from './campaignService';
import { CAMPAIGN_CHANNELS, type CampaignChannel } from './campaign.types';
import type { PersonKeys, RecipientRow } from './campaignStore';
import { allStores } from './campaignStores';

/**
 * Every campaign one person was part of, across every channel: as the account or
 * the lead they are, and by the address or number they were reached on.
 */

const notFound = () => new GraphQLError('That person was not found', { extensions: { code: 'NOT_FOUND' } });

const keysOf = (person: CampaignPerson, account: CampaignPerson | undefined): PersonKeys => ({
  type: person.type,
  id: String(person.id),
  emails: person.emails.map((email) => email.address),
  numbers: person.whatsapp ? [person.whatsapp] : [],
  user_id: account?.id ? String(account.id) : null,
});

export async function accountKeys(userId: string): Promise<PersonKeys> {
  const [person] = Types.ObjectId.isValid(userId) ? await accountsByIds([new Types.ObjectId(userId)]) : [];
  if (!person) throw notFound();
  return keysOf(person, person);
}

export async function leadKeys(leadType: AudienceLeadType, leadId: string): Promise<PersonKeys> {
  const leads = Types.ObjectId.isValid(leadId) ? await crmAudienceService.leadsByRef([{ lead_type: leadType, lead_id: new Types.ObjectId(leadId) }]) : [];
  const [person] = await leadsAsPeople(leads);
  if (!person) throw notFound();
  return keysOf(person, (await accountsBehind([person])).get(person));
}

interface Found {
  channel: CampaignChannel;
  row: RecipientRow;
}

/** Every row that is the person's, on every channel. */
async function ownRows(keys: PersonKeys): Promise<Found[]> {
  const perStore = await Promise.all(
    allStores().map(async (store) => {
      const rows = (await store.recipients?.ofPerson(keys)) ?? [];
      return rows.map((row) => ({ channel: row.channel ?? store.channels[0], row }));
    })
  );
  return perStore.flat();
}

/** The person's rows on every channel, newest first, each campaign once. */
async function rowsOf(keys: PersonKeys): Promise<Found[]> {
  const once = new Map<string, Found>();
  for (const found of await ownRows(keys)) {
    const key = `${found.channel}:${found.row.campaign_id}`;
    const known = once.get(key);
    // The same campaign may hold them twice, once left out as a duplicate: the one that was sent is the story.
    if (!known || (known.row.status === 'SKIPPED' && found.row.status !== 'SKIPPED')) once.set(key, found);
  }
  return [...once.values()].sort((a, b) => b.row.created_at.getTime() - a.row.created_at.getTime());
}

/** One page of a person's campaigns. Asked for some channels, or all of them. */
export async function personCampaigns(keys: PersonKeys, query: TableQueryInput | null | undefined, channels: readonly CampaignChannel[] | null | undefined, hide: boolean) {
  const { page, pageSize } = clampPage(query ?? {});
  const wanted = new Set<CampaignChannel>(channels?.length ? channels : CAMPAIGN_CHANNELS);
  const all = (await rowsOf(keys)).filter((found) => wanted.has(found.channel));
  const shown = all.slice((page - 1) * pageSize, page * pageSize);
  const rows = await campaignRows([...new Set(shown.map((found) => found.channel))], { campaign_id: { $in: shown.map((found) => found.row.campaign_id) } });
  const byId = new Map((await campaignsOf(rows)).map((campaign) => [campaign.id, campaign]));
  return {
    rows: shown.map(({ channel, row }) => ({
      id: row.id,
      channel,
      campaign_id: row.campaign_id,
      /** Null for one since deleted, or a message sent before there were campaigns. */
      campaign: byId.get(row.campaign_id) ?? null,
      title: byId.get(row.campaign_id)?.name ?? row.title ?? '',
      recipient: toRecipient(row, hide),
    })),
    total: all.length,
    page,
    page_size: pageSize,
  };
}

/** What they did with one of them, oldest first. */
export const personEvents = async (recipientId: string) =>
  Types.ObjectId.isValid(recipientId) ? (await eventsOf(new Types.ObjectId(recipientId))).map(toEvent) : [];

/** The same, asked for from the person's own page: only a campaign that is theirs is answered. */
export async function personCampaignEvents(keys: PersonKeys, recipientId: string) {
  const theirs = (await ownRows(keys)).some(({ row }) => row.id === recipientId);
  if (!theirs) throw new GraphQLError('That campaign is not one of theirs', { extensions: { code: 'NOT_FOUND' } });
  return personEvents(recipientId);
}

/** A person's campaigns in a few figures. */
export async function personCampaignSummary(keys: PersonKeys) {
  const all = await rowsOf(keys);
  const count = (is: (row: RecipientRow) => boolean) => all.filter(({ row }) => is(row)).length;
  return {
    campaigns: all.length,
    sent: count((row) => row.status === 'SENT'),
    opened: count((row) => row.opened_at !== null),
    clicked: count((row) => row.clicked_at !== null),
    unsubscribed: count((row) => row.unsubscribed_at !== null),
    conversions: all.reduce((sum, { row }) => sum + row.conversions, 0),
    revenue: all.reduce((sum, { row }) => sum + row.revenue, 0),
    last_at: all[0]?.row.created_at.toISOString() ?? null,
    by_channel: CAMPAIGN_CHANNELS.map((channel) => ({ channel, count: all.filter((found) => found.channel === channel).length })).filter((one) => one.count > 0),
  };
}
