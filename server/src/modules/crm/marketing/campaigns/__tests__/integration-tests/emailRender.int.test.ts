const mockEnv: Record<string, string> = {};
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async (key: string) => mockEnv[key] ?? '') }));

import mongoose, { Types } from 'mongoose';
import { ClubModel } from '@modules/clubs/club/club.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import * as emailService from '@services/email/email.service';
import { EmailCampaignRecipientModel } from '../../../emailCampaignRecipient.model';
import { MarketingCampaignModel } from '../../../marketing.model';
import { marketingService } from '../../../marketing.service';
import { forgetCampaignSettings } from '../../campaignSettings.service';
import { launchEmail } from '../../email/email.service';
import { campaignVars, findPreviewCard, previewCards, renderCampaign } from '../../email/email.render';
import { MJML, mailServer, runEmail, subscriber } from '../helpers';

/**
 * Rendering an email campaign: the card an older campaign may carry, the address
 * its button opens, and what an older campaign still says.
 */

let mail: ReturnType<typeof mailServer>;
beforeAll(() => Promise.all(Object.values(mongoose.models).map((model) => model.init())), 60_000);
beforeEach(() => {
  forgetCampaignSettings();
  for (const key of Object.keys(mockEnv)) delete mockEnv[key];
  mail = mailServer();
});
afterEach(() => mail.restore());

const CARD_MJML = '<mjml><mj-body>{{content_card}}<mj-section><mj-column><mj-text>{{content_title}}|{{content_description}}|{{content_url}}|{{content_image}}</mj-text></mj-column></mj-section></mj-body></mjml>';
const club = (over: Record<string, unknown> = {}) =>
  ClubModel.create({ club_id: 'runners', club_name: 'Zebra "Runners" & Co', club_description: '<p>Run</p>', club_feature_images_and_videos: [{ url: 'https://img/z.png', type: 'IMAGE' }], is_active: true, ...over });
const pod = (over: Record<string, unknown> = {}) =>
  PodModel.create({ pod_id: 'pod-1', pod_title: 'Evening walk', pod_description: 'Slow', pod_hosts_id: [new Types.ObjectId()], club_id: new Types.ObjectId(), pod_date_time: new Date(Date.now() + 86_400_000), pod_type: 'FREE', is_active: true, ...over });

describe('the card', () => {
  it('is the club or pod it names, with its picture and where it opens', async () => {
    mockEnv.MWEB_BASE_URL = 'https://m.duncit.test//';
    const one = await club();
    const card = await findPreviewCard('CLUB', String(one._id));
    expect(card).toMatchObject({ type: 'CLUB', cta_url: 'https://m.duncit.test/club/runners' });
    const { html, errors } = await renderCampaign({ subject: 'Hi', mjml: CARD_MJML, card_type: 'CLUB', card_ref_id: String(one._id) });
    expect(errors).toEqual([]);
    expect(html).toContain('Zebra "Runners" & Co|Run|https://m.duncit.test/club/runners|https://img/z.png');
    // As MJML it is escaped, whatever the club is called.
    const { content_card } = await campaignVars(card);
    expect(content_card).toContain('<mj-image src="https://img/z.png" alt="Zebra &quot;Runners&quot; &amp; Co"');
    expect(content_card).toContain('<mj-button href="https://m.duncit.test/club/runners"');
  });

  it('with no picture and nowhere to go is its words alone', async () => {
    const one = await pod();
    const { html, card } = await renderCampaign({ subject: 'Hi', mjml: CARD_MJML, card_type: 'POD', card_ref_id: String(one._id) });
    expect(card).toMatchObject({ type: 'POD', title: 'Evening walk', image_url: null, cta_url: null });
    expect(html).toContain('Evening walk|Slow||');
    const { content_card } = await campaignVars(card);
    expect(content_card).not.toMatch(/mj-image|mj-button/);
  });

  it('is nothing when there is none, it is gone, or only half of it is named', async () => {
    expect(await findPreviewCard('POD', String(new Types.ObjectId()))).toBeNull();
    expect(await findPreviewCard('POD', null)).toBeNull();
    expect(await findPreviewCard(null, 'x')).toBeNull();
    const { html, card } = await renderCampaign({ subject: 'Hi', mjml: CARD_MJML });
    expect(card).toBeNull();
    expect(html).toContain('|||');
  });

  it('a pod with no date and nothing said about it still has one', async () => {
    const one = await pod();
    await PodModel.collection.updateOne({ _id: one._id }, { $unset: { pod_date_time: 1, pod_description: 1, pod_images_and_videos: 1 } });
    const [card] = await previewCards('POD');
    expect(card).toMatchObject({ description: '', image_url: null, meta: null });
  });

  it.each([
    ['PUBLIC_APP_URL', 'https://app.duncit.test', 'https://app.duncit.test/club/runners'],
    ['PUBLIC_SITE_URL', 'https://duncit.test/', 'https://duncit.test/club/runners'],
    ['NONE_OF_THEM', 'x', '/club/runners'],
  ])('opens the address of %s', async (key, value, address) => {
    mockEnv[key] = value;
    await club();
    const [card] = await previewCards('CLUB');
    expect(card.cta_url).toBe(address);
  });

  it('goes by Duncit when no name is set', async () => {
    mail.restore();
    const { subject } = await renderCampaign({ subject: 'From {{app_name}}', mjml: MJML });
    expect(subject).toMatch(/^From \S+/);
  });
});

describe('an older campaign', () => {
  it('is launched with the card it was given, and reads back in full once it has been opened', async () => {
    mockEnv.MWEB_BASE_URL = 'https://m.duncit.test';
    await subscriber('a@x.com');
    const one = await club();
    const list = String(new Types.ObjectId());
    const doc = await MarketingCampaignModel.create({ campaign_id: 'older', name: 'Older', audience: 'NEWSLETTER_SUBSCRIBERS', subject: 'Hello', mjml: CARD_MJML, card: { type: 'CLUB', ref_id: String(one._id) }, status: 'DRAFT' });
    await launchEmail(doc, null);
    await runEmail('older');
    expect(mail.outbox[0].html).toContain('Zebra');
    const at = new Date('2026-11-30T10:00:00Z');
    await MarketingCampaignModel.updateOne({ campaign_id: 'older' }, { $set: { first_opened_at: at, last_opened_at: at, audience: 'AUDIENCE_LIST', audience_list_id: list, scheduled_at: at } });
    expect(await marketingService.byId('older')).toMatchObject({ first_opened_at: at.toISOString(), last_opened_at: at.toISOString(), scheduled_at: at.toISOString(), audience_list_id: list, card: { type: 'CLUB' } });
  });

  it('a list campaign made through the older API keeps its list', async () => {
    const list = String(new Types.ObjectId());
    await expect(marketingService.create({ name: 'To a list', channel: 'EMAIL', audience: 'AUDIENCE_LIST', audience_list_id: list, subject: 'Hello there', mjml: MJML })).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    expect(await MarketingCampaignModel.findOne({ name: 'To a list' }).lean()).toMatchObject({ audience: 'AUDIENCE_LIST', audience_list_id: new Types.ObjectId(list), status: 'DRAFT' });
  });

  it('with no copy of what it said is refused rather than sent as somebody else’s', async () => {
    await subscriber('a@x.com');
    const doc = await MarketingCampaignModel.create({ campaign_id: 'bare', name: 'Bare', audience: 'NEWSLETTER_SUBSCRIBERS', subject: 'Hello', mjml: MJML, status: 'SENDING', engine: 2, started_at: new Date(), prepared_at: new Date() });
    await EmailCampaignRecipientModel.create({ campaign_id: 'bare', key: 'k', slot: 'a@x.com', email: 'a@x.com', person_type: 'SUBSCRIBER', status: 'PENDING' });
    expect(await runEmail(doc.campaign_id)).toMatchObject({ status: 'FAILED' });
    expect(mail.outbox).toEqual([]);
  });

  it('a message held back with no reason given is failed, and says nothing it does not know', async () => {
    await subscriber('a@x.com');
    const send = jest.spyOn(emailService, 'sendHtmlEmail').mockResolvedValue({ skipped: true } as never);
    const doc = await MarketingCampaignModel.create({ campaign_id: 'held', name: 'Held', audience: 'NEWSLETTER_SUBSCRIBERS', subject: 'Hello', mjml: MJML, status: 'DRAFT' });
    await launchEmail(doc, null);
    expect(await runEmail('held')).toMatchObject({ status: 'FAILED', error: 'No message could be delivered' });
    expect(await EmailCampaignRecipientModel.findOne({ campaign_id: 'held' }).lean()).toMatchObject({ status: 'FAILED', reason: '' });
    send.mockRestore();
  });
});
