import crypto from 'node:crypto';
import { logs } from '@observability/log';
import { getUrlConfigs } from '@config/url-configs';
import { sendHtmlEmail } from '@services/email/email.service';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { CRM_LEAD_ENTITY_TYPES } from '@modules/crm/crm/crm.constants';
import { foundOnRow } from '../../contactMap/contactMap.people';
import { isLeadType } from '../../crmAudience/crmAudience.types';
import { EmailCampaignRecipientModel, type EmailCampaignRecipientDoc } from '../../emailCampaignRecipient.model';
import { MarketingCampaignModel, type IMarketingCampaign, type MarketingCampaignAudience } from '../../marketing.model';
import { instrumentCampaignHtml } from '../../tracking.service';
import { asEngine, type Delivery } from '../campaignEngine';
import { byHandOf } from '../campaignByHand';
import { exclusionOf, peopleOf, type CampaignAudience } from '../campaignPeople';
import { campaignSettings } from '../campaignSettings.service';
import { emailPlan } from '../reach/email.reach';
import type { Planned } from '../reach/reach.types';
import type { CampaignAudienceKind } from '../campaign.types';
import { mergePerson, personValues, type PersonValues } from './email.content';
import { renderCampaign } from './email.render';

/**
 * An email campaign, one message per person: the links, the pictures and the way
 * out are that person's own, so what each of them did is known and leaving takes
 * one click, account or not.
 */

const KIND: Readonly<Record<MarketingCampaignAudience, CampaignAudienceKind>> = {
  ALL_USERS: 'ALL_USERS',
  NEWSLETTER_SUBSCRIBERS: 'SUBSCRIBERS',
  AUDIENCE_LIST: 'LIST',
};

export const audienceOf = (doc: Pick<IMarketingCampaign, 'audience' | 'audience_list_id'>): CampaignAudience => ({
  kind: KIND[doc.audience],
  list_id: doc.audience_list_id ? String(doc.audience_list_id) : null,
});

/** Who a campaign reaches right now. */
export async function planEmail(doc: Pick<IMarketingCampaign, 'audience' | 'audience_list_id' | 'exclude_list_ids' | 'removed_people' | 'forced_people' | 'campaign_id'>) {
  const [people, isExcluded, settings] = await Promise.all([
    peopleOf(audienceOf(doc)),
    exclusionOf(doc.exclude_list_ids.map(String)),
    campaignSettings(),
  ]);
  return emailPlan(people, { isExcluded, byHand: byHandOf(doc), settings, campaign_id: doc.campaign_id });
}

/** The links and images of a tracked campaign, as one recipient's own. */
export function personalLinks(html: string, campaignId: string, key: string): string {
  // The id is a uuid this server made, so it is safe inside a pattern.
  const tracked = new RegExp(String.raw`(/t/[cio]/${campaignId}(?:/\d+)?)"`, 'g');
  return html.replaceAll(tracked, `$1?r=${key}"`);
}

/** The tracked copy of the campaigns being sent, made once each. It follows from the stored render, so it is never stored. */
const TRACKED_MAX = 32;
const tracked = new Map<string, string>();

async function trackedHtml(doc: IMarketingCampaign): Promise<string> {
  const key = `${doc.campaign_id}:${String(doc.prepared_at)}`;
  const known = tracked.get(key);
  if (known) return known;
  const { serverUrl } = await getUrlConfigs();
  const { html } = instrumentCampaignHtml(doc.rendered_html ?? '', doc.campaign_id, serverUrl);
  if (tracked.size >= TRACKED_MAX) tracked.delete([...tracked.keys()][0]);
  tracked.set(key, html);
  return html;
}

/** Render once, and store the tables its tracked links and pictures resolve against before the first one can be followed. */
async function beforeFirst(doc: IMarketingCampaign): Promise<void> {
  const rendered = await renderCampaign({
    subject: doc.subject,
    mjml: doc.mjml,
    card_type: doc.card?.type ?? null,
    card_ref_id: doc.card?.ref_id ?? null,
    campaign_id: doc.campaign_id,
  });
  if (rendered.errors.length > 0) throw new Error(rendered.errors.join('; '));
  const { serverUrl } = await getUrlConfigs();
  const { links, images } = instrumentCampaignHtml(rendered.html, doc.campaign_id, serverUrl);
  await MarketingCampaignModel.updateOne(
    { _id: doc._id },
    {
      $set: {
        // The clean render: an instrumented one would count every admin who looks at it.
        rendered_html: rendered.html,
        rendered_subject: rendered.subject,
        tracked_links: links.map((link) => ({ ...link, click_count: 0 })),
        tracked_images: images.map((image) => ({ ...image, load_count: 0 })),
      },
    }
  );
}

/** The lead's own timeline shows the campaign, as it shows every other email. */
async function logOnLead(doc: IMarketingCampaign, row: EmailCampaignRecipientDoc, subject: string): Promise<void> {
  const entity_type = CRM_LEAD_ENTITY_TYPES.find((type) => type === row.lead_type);
  if (!entity_type || !row.lead_id) return;
  await communicationLogService
    .create({
      type: 'EMAIL',
      entity_type,
      entity_id: String(row.lead_id),
      contact_name: row.name,
      contact_value: row.email,
      subject,
      status: 'SENT',
      metadata: { campaign_id: doc.campaign_id, campaign_name: doc.name },
    })
    .catch((error) => logs.server.warn('campaigns', 'logOnLead', { error, campaign_id: doc.campaign_id }));
}

/** What a mail app's own unsubscribe button uses. */
async function unsubscribeHeaders(campaignId: string, key: string): Promise<Record<string, string>> {
  const { serverUrl } = await getUrlConfigs();
  return {
    'List-Unsubscribe': `<${serverUrl}/t/u/${campaignId}?r=${key}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
}

/** One message, as one person reads it. */
export function personalMessage(doc: Pick<IMarketingCampaign, 'campaign_id' | 'rendered_subject' | 'subject'>, html: string, key: string, values: PersonValues) {
  return {
    subject: mergePerson(doc.rendered_subject || doc.subject, values, 'TEXT'),
    html: mergePerson(personalLinks(html, doc.campaign_id, key), values, 'HTML'),
  };
}

async function deliver(doc: IMarketingCampaign, row: EmailCampaignRecipientDoc): Promise<Delivery> {
  const message = personalMessage(doc, await trackedHtml(doc), row.key, personValues(row));
  const result = await sendHtmlEmail({
    to: row.email,
    ...message,
    category: 'marketing',
    replyTo: doc.reply_to || (await campaignSettings()).email_reply_to || undefined,
    source_detail: doc.name,
    headers: await unsubscribeHeaders(doc.campaign_id, row.key),
    // The campaign keeps its own copy; one per recipient would be the same page thousands of times.
    log_html: false,
  });
  if (result.skipped) {
    const reason = result.reason ?? '';
    // Left between being counted and being written to.
    return /opted out/i.test(reason) ? { status: 'SKIPPED', reason_code: 'OPTED_OUT' } : { status: 'FAILED', reason };
  }
  await logOnLead(doc, row, message.subject);
  return { status: 'SENT', set: { message_id: result.messageId } };
}

/** What older screens and the AI tools read: handed over, and refused. */
async function afterLast(doc: IMarketingCampaign): Promise<void> {
  const refused = await EmailCampaignRecipientModel.find({ campaign_id: doc.campaign_id, status: 'FAILED' }).select('email').limit(200).lean<{ email: string }[]>();
  const delivery = { accepted: doc.sent_count, rejected: doc.failed_count, rejected_addresses: refused.map((row) => row.email) };
  await MarketingCampaignModel.updateOne({ _id: doc._id }, { $set: { delivery } });
}

const toRow = (planned: Planned): Record<string, unknown> => {
  const { person, address, name } = planned;
  return {
    key: crypto.randomUUID(),
    email: address,
    name,
    first_name: person.first_name,
    last_name: person.last_name,
    city: person.city,
    state: person.state,
    person_type: person.type,
    person_id: person.id,
    lead_type: isLeadType(person.type) ? person.type : null,
    lead_id: isLeadType(person.type) ? person.id : null,
    ...foundOnRow(planned),
  };
};

export const emailEngine = asEngine<IMarketingCampaign, EmailCampaignRecipientDoc>({
  channel: 'EMAIL',
  campaigns: MarketingCampaignModel,
  rows: EmailCampaignRecipientModel as never,
  perMinute: (settings) => settings.email_per_minute,
  plan: planEmail,
  toRow: (_doc, planned) => toRow(planned),
  beforeFirst,
  deliver,
  afterLast,
});
