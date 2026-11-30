import { SmtpProvider, type PreparedEmail } from '@services/email/email.provider';
import { settingsService } from '@modules/platform/settings/settings.service';
import { UserModel } from '@modules/access/user/user.model';
import { NewsletterSubscriberModel } from '@modules/crm/newsletter/newsletter.model';
import { audienceListService } from '../../audienceList.service';
import { EmailCampaignRecipientModel, type EmailCampaignRecipientDoc } from '../../emailCampaignRecipient.model';
import { MarketingCampaignModel, type IMarketingCampaign } from '../../marketing.model';
import { WaCampaignModel, type WaCampaignDoc } from '../../waCampaign.model';
import { WaCampaignRecipientModel, type WaCampaignRecipientDoc } from '../../waCampaignRecipient.model';
import { CampaignEventModel, type CampaignEventDoc } from '../campaignEvent.model';
import { runEmailTick, runWhatsappTick } from '../campaignTick';

/** What the campaign suites share: a mail server that keeps what it was given, people to write to, and the clock. */

export const MJML = `<mjml><mj-body><mj-section><mj-column>
  <mj-text>Hello {{first_name|there}} from {{app_name}}</mj-text>
  <mj-button href="https://duncit.com/pods">See pods</mj-button>
  <mj-text><a href="https://m.duncit.test/unsubscribe">Stop these</a></mj-text>
  <mj-image src="https://cdn.duncit.test/a.png" />
</mj-column></mj-section></mj-body></mjml>`;

export const addressOf = (mail: PreparedEmail): string => [mail.to].flat()[0];

/** A mail server that takes everything, and says what it took. */
export function mailServer() {
  const outbox: PreparedEmail[] = [];
  const branding = jest.spyOn(settingsService, 'getBranding').mockResolvedValue({ app_name: 'PetPals' } as never);
  const smtp = jest.spyOn(SmtpProvider.prototype, 'send').mockImplementation(async (mail) => {
    outbox.push(mail);
    return { messageId: `m${outbox.length}`, provider: 'smtp', accepted: [mail.to].flat(), rejected: [] };
  });
  return {
    outbox,
    smtp,
    to: () => outbox.map(addressOf),
    restore: () => {
      smtp.mockRestore();
      branding.mockRestore();
    },
  };
}

let seq = 0;
export const member = (over: { email?: string | null; first_name?: string; last_name?: string; city?: string; status?: string; phone?: string; extension?: string; platforms?: string[] } = {}) => {
  seq += 1;
  const { email = `member${seq}@x.com`, first_name = 'Ana', last_name = '', city = 'Pune', status = 'ACTIVE', phone, extension = '+91', platforms } = over;
  return UserModel.create({
    auth: { ...(email === null ? {} : { email }), ...(phone ? { phone: { extension, number: phone } } : {}) },
    profile: { first_name, last_name, city },
    metadata: { status, role_keys: ['USER'] },
    ...(platforms ? { activity: { platforms } } : {}),
  });
};

export const subscriber = (email: string) => NewsletterSubscriberModel.create({ email });

/** A saved list of accounts: everybody, unless it is of one city. */
export const memberList = (city?: string, name = 'Members') =>
  audienceListService.create({ name, owner: 'Asha', filters: city ? [{ field: 'city', op: 'eq', value: city }] : [] });

/** Let the cluster's clock run until a campaign is no longer going out. */
export async function runEmail(campaignId: string, now?: Date): Promise<IMarketingCampaign> {
  for (let tick = 0; tick < 60; tick += 1) {
    await runEmailTick(now);
    const doc = await MarketingCampaignModel.findOne({ campaign_id: campaignId }).lean<IMarketingCampaign>();
    if (doc && doc.status !== 'SENDING') return doc;
    if (doc?.hold_until) return doc;
  }
  throw new Error(`campaign ${campaignId} never finished`);
}

export async function runWhatsapp(campaignId: string, now?: Date): Promise<WaCampaignDoc> {
  for (let tick = 0; tick < 60; tick += 1) {
    await runWhatsappTick(now);
    const doc = await WaCampaignModel.findOne({ campaign_id: campaignId }).lean<WaCampaignDoc>();
    if (doc && doc.status !== 'SENDING') return doc;
    if (doc?.hold_until) return doc;
  }
  throw new Error(`campaign ${campaignId} never finished`);
}

export const emailRows = (campaign_id: string) => EmailCampaignRecipientModel.find({ campaign_id }).sort({ email: 1, name: 1 }).lean<EmailCampaignRecipientDoc[]>();
export const waRows = (campaign_id: string) => WaCampaignRecipientModel.find({ campaign_id }).sort({ name: 1 }).lean<WaCampaignRecipientDoc[]>();
export const events = (campaign_id: string) => CampaignEventModel.find({ campaign_id }).sort({ at: 1, _id: 1 }).lean<CampaignEventDoc[]>();

/** Whose request it looks like. */
export const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
export const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
export const CRAWLER = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';

export const ago = (ms: number) => new Date(Date.now() - ms);
