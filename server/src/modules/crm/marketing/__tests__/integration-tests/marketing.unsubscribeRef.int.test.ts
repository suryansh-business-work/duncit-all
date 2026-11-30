// SMTP is the one outside call a campaign makes; everything else runs for real.
jest.mock('@services/email/email.service', () => {
  const actual = jest.requireActual('@services/email/email.service');
  return { ...actual, sendHtmlEmail: jest.fn() };
});
// Deterministic site URLs: every other key reads blank and falls back to its built-in default.
jest.mock('@config/runtimeEnv', () => ({
  getRuntimeEnvValue: jest.fn(async (key: string) => (key === 'MWEB_BASE_URL' ? 'https://m.duncit.test' : '')),
}));

/**
 * The unsubscribe link in a campaign says which campaign it was in, so the
 * change log can name the message that made somebody leave.
 */
import { sendHtmlEmail } from '@services/email/email.service';
import { settingsService } from '@modules/platform/settings/settings.service';
import { mailPreferenceAnalytics } from '@modules/content/mailPreference/mailPreference.analytics';
import { mailPreferenceService } from '@modules/content/mailPreference/mailPreference.service';
import { NewsletterSubscriberModel } from '@modules/crm/newsletter/newsletter.model';
import { MarketingCampaignModel } from '../../marketing.model';
import { marketingService } from '../../marketing.service';

const mockSend = jest.mocked(sendHtmlEmail);

const input = {
  name: 'Diwali pods',
  channel: 'EMAIL',
  audience: 'NEWSLETTER_SUBSCRIBERS',
  subject: 'Diwali is here',
  mjml: '<mjml><mj-body><mj-section><mj-column><mj-text><a href="{{unsubscribe_url}}">Stop these</a></mj-text></mj-column></mj-section></mj-body></mjml>',
};

const campaigns = () => MarketingCampaignModel.find({}).lean();
const unsubscribeLinks = (html: string) =>
  [...html.matchAll(/href="([^"]*\/unsubscribe[^"]*)"/g)].map(([, href]) => new URL(href.replaceAll('&amp;', '&')));

let brandingSpy: jest.SpyInstance;
beforeEach(() => {
  brandingSpy = jest.spyOn(settingsService, 'getBranding').mockResolvedValue({ app_name: 'PetPals' } as never);
  mockSend.mockImplementation(async (opts: { bcc?: string[] }) => ({ accepted: opts.bcc ?? [], rejected: [] }) as never);
});
// Only the spy is restored: the module mocks above keep their implementations.
afterEach(() => brandingSpy.mockRestore());

describe('a campaign’s unsubscribe link', () => {
  it('names the campaign it was sent in, and nobody in particular', async () => {
    await NewsletterSubscriberModel.insertMany([{ email: 'a@x.com' }, { email: 'b@x.com' }]);
    await marketingService.create(input);

    const [campaign] = await campaigns();
    expect(campaign).toMatchObject({ status: 'SENT', error: null });
    const [link, ...more] = unsubscribeLinks(campaign.rendered_html ?? '');
    expect(more).toEqual([]);
    expect([...link.searchParams.entries()]).toEqual([['r', `campaign:${campaign.campaign_id}`]]);
    // The tracked copy that left points at the same place.
    expect(campaign.tracked_links.map((item) => new URL(item.url.replaceAll('&amp;', '&')).searchParams.get('r'))).toEqual([
      `campaign:${campaign.campaign_id}`,
    ]);
  });

  it('is what the change log names the campaign by', async () => {
    await NewsletterSubscriberModel.insertMany([{ email: 'a@x.com' }]);
    await marketingService.create(input);
    const [campaign] = await campaigns();
    const ref = unsubscribeLinks(campaign.rendered_html ?? '')[0].searchParams.get('r');

    await mailPreferenceService.apply('a@x.com', ['marketing'], false, { trigger: 'SETTINGS', ref, confirm: false });
    const [row] = (await mailPreferenceAnalytics.logsTable()).rows;
    expect(row).toMatchObject({ ref_kind: 'campaign', ref_id: campaign.campaign_id, ref_name: 'Diwali pods' });
  });

  it('names no campaign in a preview, which is not a send', async () => {
    const preview = await marketingService.renderPreview(input);
    const [link] = unsubscribeLinks(preview.html);
    expect(link.search).toBe('');
  });
});
