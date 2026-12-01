import { mailPreferenceService } from '@modules/content/mailPreference/mailPreference.service';
import { mailPreferenceUrl } from '@modules/content/mailPreference/mailPreference.token';
import { REF_CAMPAIGN } from '@modules/content/mailPreference/preferenceChange';
import { getUrlConfigs } from '@config/url-configs';
import { EmailCampaignRecipientModel, type EmailCampaignRecipientDoc } from '../../emailCampaignRecipient.model';
import { MarketingCampaignModel } from '../../marketing.model';
import { recordEvent } from '../campaignEvent.service';
import type { EventSource } from '../campaignEvent.model';
import { tooSoon, type VisitorFacts } from '../campaignVisitor';
import { mergePerson, personValues } from './email.content';

/** What one person did with the email they were sent. Their links carry the key of their row. */

interface Seen {
  campaign_id: string;
  key?: string;
  at: Date;
  visitor?: VisitorFacts | null;
}

const rowOf = ({ campaign_id, key }: Pick<Seen, 'campaign_id' | 'key'>): Promise<EmailCampaignRecipientDoc | null> =>
  key ? EmailCampaignRecipientModel.findOne({ campaign_id, key }).lean<EmailCampaignRecipientDoc>().exec() : Promise.resolve(null);

const bump = (campaign_id: string, field: string) => MarketingCampaignModel.updateOne({ campaign_id }, { $inc: { [field]: 1 } });

/** The first time of something, stamped once; true when this was it. */
async function firstTime(row: EmailCampaignRecipientDoc, field: 'opened_at' | 'clicked_at' | 'machine_opened_at' | 'unsubscribed_at', at: Date): Promise<boolean> {
  const { modifiedCount } = await EmailCampaignRecipientModel.updateOne({ _id: row._id, [field]: null }, { $set: { [field]: at } });
  return modifiedCount > 0;
}

/** An open by a person. A click with no open before it is one too: pictures are often blocked. */
async function stampOpen(row: EmailCampaignRecipientDoc, at: Date, again: boolean): Promise<void> {
  if (await firstTime(row, 'opened_at', at)) await bump(row.campaign_id, 'unique_open_count');
  if (again) await EmailCampaignRecipientModel.updateOne({ _id: row._id }, { $set: { last_opened_at: at }, $inc: { open_count: 1 } });
}

const byMachine = ({ visitor, at }: Seen, row: EmailCampaignRecipientDoc): boolean => Boolean(visitor?.machine) || tooSoon(row.sent_at, at);

/**
 * The message was opened. False when it was not a person: a mail server fetched
 * it on its own, which is kept but never counted.
 */
export async function noteOpened(seen: Seen & { source: Extract<EventSource, 'PIXEL' | 'IMAGE'> }): Promise<boolean> {
  const row = await rowOf(seen);
  if (!row) return !seen.visitor?.machine;
  const machine = byMachine(seen, row);
  await recordEvent({ channel: 'EMAIL', campaign_id: row.campaign_id, recipient: row, kind: 'OPENED', source: seen.source, at: seen.at, visitor: seen.visitor, machine });
  if (machine) {
    if (await firstTime(row, 'machine_opened_at', seen.at)) await bump(row.campaign_id, 'machine_open_count');
    return false;
  }
  await stampOpen(row, seen.at, seen.source === 'PIXEL');
  return true;
}

/** Asking to leave is reading the message, not being interested in what it offered. */
export async function noteRead(seen: Seen): Promise<void> {
  const row = await rowOf(seen);
  if (row && !byMachine(seen, row)) await stampOpen(row, seen.at, false);
}

/** A link was followed. False when a scanner did, which is kept but never counted. */
export async function noteClicked(seen: Seen & { index: number; url: string }): Promise<boolean> {
  const row = await rowOf(seen);
  if (!row) return !seen.visitor?.machine;
  const machine = byMachine(seen, row);
  await recordEvent({
    channel: 'EMAIL',
    campaign_id: row.campaign_id,
    recipient: row,
    kind: 'CLICKED',
    source: 'LINK',
    at: seen.at,
    visitor: seen.visitor,
    link_index: seen.index,
    url: seen.url,
    machine,
  });
  if (machine) return false;
  await stampOpen(row, seen.at, false);
  if (await firstTime(row, 'clicked_at', seen.at)) await bump(row.campaign_id, 'unique_click_count');
  await EmailCampaignRecipientModel.updateOne({ _id: row._id }, { $set: { last_clicked_at: seen.at }, $inc: { click_count: 1 } });
  return true;
}

/** A link with what it says about the person filled in, as an address can carry it. */
export async function personalUrl(url: string, seen: Pick<Seen, 'campaign_id' | 'key'>): Promise<string> {
  if (!url.includes('{{')) return url;
  const row = await rowOf(seen);
  const values = personValues(row ?? { first_name: '', last_name: '', city: '', state: '' });
  const encoded = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, encodeURIComponent(value)])) as typeof values;
  return mergePerson(url, encoded, 'TEXT');
}

/** This person's own one-click way out, or null when the link is not theirs. */
export async function unsubscribeUrl(campaign_id: string, key?: string): Promise<string | null> {
  const row = await rowOf({ campaign_id, key });
  if (!row) return null;
  const { appUrl } = await getUrlConfigs();
  return mailPreferenceUrl(appUrl, row.email, `${REF_CAMPAIGN}:${campaign_id}`);
}

/** A mail app's own unsubscribe button: the person is out, with no page in between. */
export async function leave(campaign_id: string, key?: string): Promise<boolean> {
  const row = await rowOf({ campaign_id, key });
  if (!row) return false;
  await mailPreferenceService.set({ email: row.email, category: 'marketing', enabled: false, trigger: 'UNSUBSCRIBE_LINK', ref: `${REF_CAMPAIGN}:${campaign_id}` });
  return true;
}

/** Somebody stopped marketing email from a campaign's link: the campaign says so, once. */
export async function noteUnsubscribed(campaign_id: string, email: string, at = new Date()): Promise<void> {
  const row = await EmailCampaignRecipientModel.findOne({ campaign_id, slot: email }).lean<EmailCampaignRecipientDoc>();
  if (!row || !(await firstTime(row, 'unsubscribed_at', at))) return;
  await bump(campaign_id, 'unsubscribe_count');
  await recordEvent({ channel: 'EMAIL', campaign_id, recipient: row, kind: 'UNSUBSCRIBED', source: 'PAGE', at });
}
