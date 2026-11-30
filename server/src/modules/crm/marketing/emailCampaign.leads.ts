import crypto from 'node:crypto';
import { logs } from '@observability/log';
import { sendHtmlEmail } from '@services/email/email.service';
import { mailPreferenceUrl } from '@modules/content/mailPreference/mailPreference.token';
import { REF_CAMPAIGN } from '@modules/content/mailPreference/preferenceChange';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { getUrlConfigs } from '../../../config/url-configs';
import { EmailCampaignRecipientModel, type EmailRecipientStatus } from './emailCampaignRecipient.model';
import type { EmailLead } from './crmAudience/crmAudience.service';

/**
 * An email campaign to a CRM audience.
 *
 * A campaign to members goes out bcc'd, fifty at a time, and its unsubscribe
 * link asks them to sign in. A lead has no account to sign in to, so each gets a
 * message of their own: the opt-out is one click, and the opens and clicks are
 * theirs. What happened to each is kept, and is what the CRM's own filters read.
 */

/** The links and images of a tracked campaign, as this recipient's own. */
export function personalLinks(html: string, campaignId: string, key: string): string {
  // The id is a uuid this server made, so it is safe inside a pattern.
  const tracked = new RegExp(`(/t/[cio]/${campaignId}(?:/\\d+)?)"`, 'g');
  return html.replaceAll(tracked, `$1?r=${key}"`);
}

export interface LeadCampaign {
  campaign_id: string;
  name: string;
  subject: string;
  /** The tracked HTML, before it is made anybody's own. */
  html: string;
}

export interface LeadSendCounts {
  sent: number;
  skipped: number;
  failed: number;
}

/** Claim an address for this campaign. False when an earlier run already did. */
async function claim(campaign: LeadCampaign, lead: EmailLead, key: string): Promise<boolean> {
  try {
    await EmailCampaignRecipientModel.create({
      campaign_id: campaign.campaign_id,
      key,
      email: lead.email,
      name: lead.name,
      lead_type: lead.lead_type,
      lead_id: lead.lead_id,
      status: 'SENDING',
    });
    return true;
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return false;
    throw error;
  }
}

const settle = (campaignId: string, email: string, status: EmailRecipientStatus, reason = '') =>
  EmailCampaignRecipientModel.updateOne({ campaign_id: campaignId, email }, { $set: { status, reason } });

/** The lead's own timeline shows the campaign, as it shows every other email. */
async function logOnLead(campaign: LeadCampaign, lead: EmailLead): Promise<void> {
  await communicationLogService
    .create({
      type: 'EMAIL',
      entity_type: lead.lead_type,
      entity_id: String(lead.lead_id),
      contact_name: lead.name,
      contact_value: lead.email,
      subject: campaign.subject,
      status: 'SENT',
      metadata: { campaign_id: campaign.campaign_id, campaign_name: campaign.name },
    })
    .catch((error) => logs.server.warn('emailCampaign', 'logOnLead', { error, campaign_id: campaign.campaign_id }));
}

async function sendOne(campaign: LeadCampaign, lead: EmailLead): Promise<EmailRecipientStatus | null> {
  const key = crypto.randomUUID();
  if (!(await claim(campaign, lead, key))) return null;
  const result = await sendHtmlEmail({
    to: lead.email,
    subject: campaign.subject,
    html: personalLinks(campaign.html, campaign.campaign_id, key),
    category: 'marketing',
    source_detail: `${campaign.name} (CRM audience)`,
  });
  if (result.skipped) {
    const reason = result.reason ?? '';
    const status = /opted out/i.test(reason) ? 'SKIPPED' : 'FAILED';
    await settle(campaign.campaign_id, lead.email, status, reason);
    return status;
  }
  await settle(campaign.campaign_id, lead.email, 'SENT');
  await logOnLead(campaign, lead);
  return 'SENT';
}

/** Write to every lead, one at a time, and count what happened over every run of this campaign. */
export async function sendToLeads(campaign: LeadCampaign, leads: readonly EmailLead[]): Promise<LeadSendCounts> {
  for (const lead of leads) await sendOne(campaign, lead);
  const count = (status: EmailRecipientStatus) =>
    EmailCampaignRecipientModel.countDocuments({ campaign_id: campaign.campaign_id, status });
  const [sent, skipped, failed, stuck] = await Promise.all([count('SENT'), count('SKIPPED'), count('FAILED'), count('SENDING')]);
  return { sent, skipped, failed: failed + stuck };
}

/** Let the leads a failed send did not reach be tried again. Nobody it reached, refused or may have reached is. */
export async function releaseFailedLeads(campaignId: string): Promise<void> {
  await EmailCampaignRecipientModel.deleteMany({ campaign_id: campaignId, status: 'FAILED' });
}

/** One recipient of a campaign by the key their links carry, or null. */
const recipientOf = (campaignId: string, key?: string) =>
  key ? EmailCampaignRecipientModel.findOne({ campaign_id: campaignId, key }) : null;

export const leadCampaignTracking = {
  /** Stamp the first time this recipient opened it. */
  async opened(campaignId: string, key?: string, now = new Date()): Promise<void> {
    if (!key) return;
    await EmailCampaignRecipientModel.updateOne({ campaign_id: campaignId, key, opened_at: null }, { $set: { opened_at: now } });
  },

  /** Stamp the first time this recipient clicked. A click is an open too. */
  async clicked(campaignId: string, key?: string, now = new Date()): Promise<void> {
    if (!key) return;
    await EmailCampaignRecipientModel.updateOne({ campaign_id: campaignId, key, clicked_at: null }, { $set: { clicked_at: now } });
    await leadCampaignTracking.opened(campaignId, key, now);
  },

  /** This recipient's own one-click unsubscribe, or null when the link is not theirs. */
  async unsubscribeUrl(campaignId: string, key?: string): Promise<string | null> {
    const recipient = await recipientOf(campaignId, key);
    if (!recipient) return null;
    const { appUrl } = await getUrlConfigs();
    return mailPreferenceUrl(appUrl, recipient.email, `${REF_CAMPAIGN}:${campaignId}`);
  },
};
