/**
 * A campaign's links made its own: one for each page it leads to, reused however
 * often and wherever it is written, and never a short link to a short link.
 */
import { Types } from 'mongoose';
import { getUrlConfigs } from '@config/url-configs';
import { ShortLinkModel } from '../../../../shortLink.model';
import { shortLinkService } from '../../../../shortLink.service';
import { shortLinkPolicyService, __resetShortLinkPolicyCache } from '../../../../shortLinkPolicy.service';
import { forgetCampaignSettings, updateCampaignSettings } from '../../../campaignSettings.service';
import { campaignSlug } from '../../../campaignUtm';
import type { SocialChannel } from '../../../campaign.types';
import type { ScheduledPostInput } from '../../../../social/social.publish.service';
import { trackedInput } from '../../social.links';
import { MarketingSocialCampaignModel } from '../../socialCampaign.model';
import { campaignOf, indexesBuilt, stored } from '../fixtures';

beforeAll(indexesBuilt, 60_000);

const USER = new Types.ObjectId().toHexString();
const PODS = 'https://duncit.com/pods/dog-park';
const CLUBS = 'https://mweb.duncit.com/clubs';

const input = (text: string, over: Partial<ScheduledPostInput> = {}): ScheduledPostInput => ({ text, account_ids: [], mode: 'SCHEDULE', ...over });
const links = () => ShortLinkModel.find().sort({ _id: 1 }).lean();
const shortUrl = async (code: string) => `${(await getUrlConfigs()).websiteUrl}/${code}`;

beforeEach(async () => {
  await Promise.all([MarketingSocialCampaignModel.deleteMany({}), ShortLinkModel.deleteMany({})]);
  await updateCampaignSettings({ utm_enabled: true });
  __resetShortLinkPolicyCache();
});

describe('a post’s links', () => {
  it('become the campaign’s own, each page once, with what they stand for kept', async () => {
    const doc = await campaignOf({ name: 'Diwali dogs' });
    const { text } = await trackedInput(input(`Pods: ${PODS}, clubs: ${CLUBS}. Pods again: ${PODS}!`), doc.campaign_id, USER);
    const [pods, clubs] = await links();
    const [podsUrl, clubsUrl] = [await shortUrl(pods.code), await shortUrl(clubs.code)];
    expect(text).toBe(`Pods: ${podsUrl}, clubs: ${clubsUrl}. Pods again: ${podsUrl}!`);
    expect(pods).toMatchObject({
      label: 'Social campaign · Diwali dogs',
      destination_url: PODS,
      source: 'INSTAGRAM',
      medium: 'SOCIAL',
      campaign_id: doc.campaign_id,
      utm_campaign: campaignSlug('Diwali dogs', doc.campaign_id),
      created_by: USER,
    });
    expect((await stored(doc.campaign_id)).links).toEqual([
      expect.objectContaining({ short_link_id: String(pods._id), url: PODS, short_url: podsUrl, label: 'duncit.com/pods/dog-park', clicks: 0 }),
      expect.objectContaining({ short_link_id: String(clubs._id), url: CLUBS, short_url: clubsUrl }),
    ]);
  });

  it('are the same ones in the next post, and stay what they are when they are already the campaign’s', async () => {
    const doc = await campaignOf();
    const first = await trackedInput(input(PODS), doc.campaign_id, USER);
    const second = await trackedInput(input(`Now ${PODS} and ${first.text}`), doc.campaign_id, USER);
    expect(second.text).toBe(`Now ${first.text} and ${first.text}`);
    expect(await ShortLinkModel.countDocuments()).toBe(1);
    expect((await stored(doc.campaign_id)).links).toHaveLength(1);
  });

  it('are made in the captions and the first comment too', async () => {
    const doc = await campaignOf();
    const out = await trackedInput(input('No link here', { captions: [{ platform: 'INSTAGRAM', text: `Cap ${PODS}` }], first_comment: `Com ${PODS}` }), doc.campaign_id, USER);
    const [link] = await links();
    const url = await shortUrl(link.code);
    expect(out).toMatchObject({ text: 'No link here', captions: [{ platform: 'INSTAGRAM', text: `Cap ${url}` }], first_comment: `Com ${url}` });
  });

  it.each<[SocialChannel, string]>([
    ['FACEBOOK', 'FACEBOOK'],
    ['THREADS', 'THREADS'],
    ['YOUTUBE', 'YOUTUBE'],
    ['LINKEDIN', 'LINKEDIN'],
    ['X', 'X_TWITTER'],
  ])('come from %s as %s', async (channel, source) => {
    const doc = await campaignOf({ channel });
    await trackedInput(input(PODS), doc.campaign_id, USER);
    expect((await links())[0].source).toBe(source);
  });

  it('carry no campaign tag when the settings leave tags out', async () => {
    await updateCampaignSettings({ utm_enabled: false });
    const doc = await campaignOf();
    await trackedInput(input(PODS), doc.campaign_id, USER);
    expect((await links())[0]).toMatchObject({ campaign_id: doc.campaign_id, utm_campaign: null });
    forgetCampaignSettings();
  });
});

describe('a short link in a post', () => {
  it('of somebody else’s leads where that leads, and is counted for this campaign alone', async () => {
    const other = await shortLinkService.create({ label: 'Poster', destination_url: PODS, source: 'QR_CODE', medium: 'QR_CODE' }, USER);
    const doc = await campaignOf();
    const { text } = await trackedInput(input(`Scan ${other.short_url}/`), doc.campaign_id, USER);
    const mine = await ShortLinkModel.findOne({ campaign_id: doc.campaign_id }).lean();
    expect(mine).toMatchObject({ destination_url: PODS });
    expect(mine?.code).not.toBe(other.code);
    expect(text).toBe(`Scan ${await shortUrl(mine?.code ?? '')}`);
  });

  it('with a path of its own leads where that leads, like any other short link', async () => {
    const other = await shortLinkService.create(
      { label: 'Diwali', destination_url: PODS, source: 'QR_CODE', medium: 'QR_CODE', code: 'diwali-sale' },
      USER,
    );
    const doc = await campaignOf();
    await trackedInput(input(`Join ${other.short_url}`), doc.campaign_id, USER);
    const mine = await ShortLinkModel.findOne({ campaign_id: doc.campaign_id }).lean();
    expect(mine).toMatchObject({ destination_url: PODS });
  });

  it('that does not exist is a page like any other', async () => {
    const doc = await campaignOf();
    const unknown = await shortUrl('Zz9Zz9Zz');
    await trackedInput(input(unknown), doc.campaign_id, USER);
    expect((await links())[0].destination_url).toBe(new URL(unknown).toString());
  });

  it('that was retired is replaced by a new one to the same page', async () => {
    const doc = await campaignOf();
    await trackedInput(input(PODS), doc.campaign_id, USER);
    await ShortLinkModel.updateMany({}, { $set: { is_active: false } });
    await trackedInput(input(PODS), doc.campaign_id, USER);
    expect(await ShortLinkModel.countDocuments({ campaign_id: doc.campaign_id })).toBe(2);
    expect((await stored(doc.campaign_id)).links).toHaveLength(2);
  });
});

describe('what is left alone', () => {
  it('is a draft, a post of no campaign, and a post whose campaign is gone', async () => {
    const doc = await campaignOf();
    const draft = input(PODS, { mode: 'DRAFT' });
    expect(await trackedInput(draft, doc.campaign_id, USER)).toBe(draft);
    const plain = input(PODS);
    expect(await trackedInput(plain, '', USER)).toBe(plain);
    expect(await trackedInput(plain, 'gone', USER)).toBe(plain);
    expect(await ShortLinkModel.countDocuments()).toBe(0);
  });

  it('is what only looks like an address', async () => {
    const doc = await campaignOf();
    const { text } = await trackedInput(input(`https://[ then ${PODS}`), doc.campaign_id, USER);
    expect(text).toBe(`https://[ then ${await shortUrl((await links())[0].code)}`);
  });

  it('is a post without links', async () => {
    const doc = await campaignOf();
    expect(await trackedInput(input('Just words. duncit.com'), doc.campaign_id, USER)).toMatchObject({ text: 'Just words. duncit.com' });
    expect(await ShortLinkModel.countDocuments()).toBe(0);
  });
});

describe('an address that cannot be tracked', () => {
  it('is refused with the address and the reason', async () => {
    const doc = await campaignOf();
    await expect(trackedInput(input('http://partner.com/offer'), doc.campaign_id, USER)).rejects.toMatchObject({
      message: expect.stringMatching(/^http:\/\/partner\.com\/offer cannot be tracked\. An external destination has to be https/),
      extensions: { code: 'BAD_USER_INPUT', field: 'posts' },
    });
    await shortLinkPolicyService.update({ blocked_domains: ['rival.com'] });
    await expect(trackedInput(input('https://rival.com/x'), doc.campaign_id, USER)).rejects.toThrow('rival.com is on the blocked-domain list');
    await shortLinkPolicyService.update({ blocked_domains: [] });
  });

  it('is not blamed for a failure of ours', async () => {
    const doc = await campaignOf();
    const spy = jest.spyOn(shortLinkService, 'create').mockRejectedValueOnce(new Error('the database went away'));
    await expect(trackedInput(input(PODS), doc.campaign_id, USER)).rejects.toThrow('the database went away');
    spy.mockRestore();
  });
});
