/**
 * How one post did: each network asked with its account's own access, no more
 * often than the figures go stale, what it gave kept as that day's snapshot,
 * and what cannot be read now shown as it was, with the reason.
 */
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));
jest.mock('@config/redis', () => ({ ...jest.requireActual<object>('@config/redis'), cacheGet: jest.fn(), cacheSet: jest.fn() }));

import { Types } from 'mongoose';
import { cacheGet, cacheSet } from '@config/redis';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { makeContext } from '@test/harness';
import { NOW, answer, asked, header, hoursAgo, network, query, refuse } from '../../../campaigns/social/__tests__/fakeNetwork';
import { IMAGE, campaignOf, connected, indexesBuilt, published } from '../../../campaigns/social/__tests__/fixtures';
import { MarketingSocialCampaignModel } from '../../../campaigns/social/socialCampaign.model';
import { SocialPostInsightModel, type SocialPostInsightDoc } from '../../../campaigns/social/socialPostInsight.model';
import { SocialAccountModel, SocialPostModel } from '../../social.model';
import { socialPostInsights } from '../../social.postInsights';
import { socialPostInsightsResolvers } from '../../social.postInsights.resolver';
import { SocialScheduledPostModel } from '../../social.publish.model';
import { sealToken } from '../../social.tokens';

beforeAll(indexesBuilt, 60_000);

/** Redis as the suite needs it: what is put in can be read back. */
const cache = new Map<string, unknown>();

beforeEach(async () => {
  network.mockReset();
  cache.clear();
  jest.mocked(cacheGet).mockReset().mockImplementation((key) => Promise.resolve((cache.get(key) ?? null) as never));
  jest.mocked(cacheSet).mockReset().mockImplementation((key, value) => {
    cache.set(key, value);
    return Promise.resolve();
  });
  await EnvEntryModel.create({ name: 'X', category: 'SOCIAL_X', is_default: true, config: { client_id: 'id', client_secret: 'shh' } });
});

const minutesOn = (minutes: number): Date => new Date(NOW.getTime() + minutes * 60_000);

const onX = (over: Record<string, unknown> = {}) => connected('X', { access_token: sealToken('x-access'), scopes: ['tweet.read'], ...over });

const out = (account_id: string, external_id: string, over: Record<string, unknown> = {}) => ({
  account_id,
  platform: 'X',
  status: 'PUBLISHED',
  external_id,
  permalink: `https://x.com/duncit/status/${external_id}`,
  published_at: hoursAgo(5),
  ...over,
});

/** A post of the calendar, with the accounts it went to. */
async function posted(targets: Record<string, unknown>[], over: Record<string, unknown> = {}): Promise<string> {
  const doc = await SocialScheduledPostModel.create({ text: 'Pets of Pune', media: [IMAGE], media_url: IMAGE.url, media_type: 'IMAGE', status: 'PUBLISHED', published_at: hoursAgo(5), targets, ...over });
  return String(doc._id);
}

/** A post its account's sync read back. */
async function synced(account_id: string, external_id: string): Promise<string> {
  const doc = await SocialPostModel.create({ account_id, platform: 'X', external_id, text: 'Pets of Pune', permalink: 'https://x.com/p', published_at: hoursAgo(5) });
  return String(doc._id);
}

/** X's two answers about a post: its counts (7 people did something), then who followed. */
function tells(id: string, views: number): void {
  answer({
    data: [
      {
        id,
        public_metrics: { impression_count: views, like_count: 3, reply_count: 1, retweet_count: 2, quote_count: 1, bookmark_count: 0 },
        non_public_metrics: { url_link_clicks: 5, user_profile_clicks: 4 },
      },
    ],
  });
  answer({ data: [{ id, follows: 2 }] });
}

const look = (id: string, at = NOW) => socialPostInsights({ kind: 'PLANNED', id }, at);
const refreshed = (id: string, at: Date) => socialPostInsights({ kind: 'PLANNED', id, refresh: true }, at);

type Insight = Awaited<ReturnType<typeof look>>[number];
const figure = (insight: Insight, metric: string) => insight.figures.find((one) => one.metric === metric);

const snapshots = () => SocialPostInsightModel.find().sort({ day: 1, external_id: 1 }).lean<SocialPostInsightDoc[]>();

describe('a post written in Duncit', () => {
  it('has nothing to show before it is out, and no network is asked', async () => {
    const account = await onX();
    const id = await posted([out(account, '', { status: 'PENDING' })], { status: 'SCHEDULED', published_at: null });
    expect(await look(id)).toEqual([]);
    expect(network).not.toHaveBeenCalled();
  });

  it('is asked about with its account’s own access, and every figure comes back and is kept as the day’s', async () => {
    const account = await onX({ name: 'Duncit on X' });
    const syncedId = await synced(account, '11');
    const id = await posted([out(account, '11')]);
    tells('11', 100);
    const [insight, ...rest] = await look(id);
    expect(rest).toEqual([]);
    expect(header(0, 'Authorization')).toBe('Bearer x-access');
    expect(query(0).ids).toBe('11');
    expect(insight).toMatchObject({
      account_id: account,
      account_name: 'Duncit on X',
      platform: 'X',
      permalink: 'https://x.com/duncit/status/11',
      published_at: hoursAgo(5).toISOString(),
      synced_post_id: syncedId,
      deleted_at: null,
      read_at: NOW.toISOString(),
      read_error: '',
      engagement_rate: 7,
    });
    expect(figure(insight, 'VIEWS')).toEqual({ metric: 'VIEWS', value: 100, gap: null, why: '', posts: 1 });
    expect(figure(insight, 'LINK_CLICKS')).toMatchObject({ value: 5 });
    expect(figure(insight, 'REACH')).toMatchObject({ value: null, gap: 'NOT_SUPPORTED', why: 'X does not count this here.' });
    expect(await snapshots()).toMatchObject([
      { account_id: account, external_id: '11', platform: 'X', campaign_id: '', day: '2026-11-30', figures: { views: 100 }, gaps: { reach: 'NOT_SUPPORTED' }, read_at: NOW },
    ]);
  });

  it('is asked about again only once its figures are a quarter of an hour old', async () => {
    const id = await posted([out(await onX(), '11')]);
    tells('11', 100);
    await look(id);
    const [soon] = await look(id, minutesOn(14));
    expect(asked()).toHaveLength(2);
    expect(figure(soon, 'VIEWS')?.value).toBe(100);
    expect(soon.read_at).toBe(NOW.toISOString());

    tells('11', 130);
    const [later] = await look(id, minutesOn(15));
    expect(figure(later, 'VIEWS')?.value).toBe(130);
    expect(later.read_at).toBe(minutesOn(15).toISOString());
    // One snapshot a day: the day's last.
    expect((await snapshots()).map((one) => one.figures.views)).toEqual([130]);
  });

  it('is asked about at once when somebody wants it now, at most once a minute', async () => {
    const id = await posted([out(await onX(), '11')]);
    tells('11', 100);
    await look(id);
    await refreshed(id, minutesOn(0.5));
    expect(asked()).toHaveLength(2);
    tells('11', 101);
    const [insight] = await refreshed(id, minutesOn(1));
    expect(figure(insight, 'VIEWS')?.value).toBe(101);
  });

  it('keeps the figures it has when the network refuses, with when they were read and why there are none newer', async () => {
    const id = await posted([out(await onX(), '11')]);
    tells('11', 100);
    await look(id);
    refuse(429, { title: 'Too Many Requests' });
    const [insight] = await look(id, minutesOn(20));
    expect(figure(insight, 'VIEWS')?.value).toBe(100);
    expect(insight).toMatchObject({ read_at: NOW.toISOString(), read_error: 'X is limiting how often it may be asked. It is asked again later.' });
    expect((await snapshots())[0].read_at).toEqual(NOW);
  });

  it('says why when nothing was ever read, and does not ask a network that refused again for a while', async () => {
    const id = await posted([out(await onX(), '11')]);
    refuse(429, { title: 'Too Many Requests' });
    const [first] = await look(id);
    const askedOnce = asked().length;
    expect(first).toMatchObject({ read_at: null, read_error: '', engagement_rate: null });
    expect(figure(first, 'VIEWS')).toMatchObject({ value: null, gap: 'RATE_LIMITED', why: 'X is limiting how often it may be asked. It is asked again later.' });

    const [second] = await look(id, minutesOn(10));
    expect(asked()).toHaveLength(askedOnce);
    expect(figure(second, 'VIEWS')?.gap).toBe('RATE_LIMITED');
    expect(await snapshots()).toEqual([]);

    tells('11', 100);
    const [third] = await refreshed(id, minutesOn(10));
    expect(figure(third, 'VIEWS')?.value).toBe(100);
  });

  it('reads one account although another has to be connected again, and leaves out one that refused the post', async () => {
    const [lapsed, good, refused] = [await onX({ status: 'EXPIRED', name: 'Old' }), await onX({ name: 'New' }), await onX()];
    const id = await posted([out(lapsed, '11'), out(good, '22'), out(refused, '', { status: 'FAILED' })], { status: 'PARTIAL' });
    tells('22', 40);
    const insights = await look(id);
    expect(insights.map((one) => [one.account_name, figure(one, 'VIEWS')?.value, figure(one, 'VIEWS')?.gap])).toEqual([
      ['Old', null, 'RECONNECT'],
      ['New', 40, null],
    ]);
  });

  it('keeps what was read of an account that is no longer connected, which has no name any more', async () => {
    const account = new Types.ObjectId().toHexString();
    await SocialPostInsightModel.create({ account_id: account, external_id: '11', platform: 'X', campaign_id: '', day: '2026-11-20', figures: { views: 90 }, gaps: {}, read_at: hoursAgo(240) });
    const [insight] = await look(await posted([out(account, '11')]));
    expect(insight).toMatchObject({ account_name: '', synced_post_id: null, read_at: hoursAgo(240).toISOString() });
    expect(insight.read_error).toContain('no longer connected');
    expect(figure(insight, 'VIEWS')?.value).toBe(90);
    expect(network).not.toHaveBeenCalled();
  });

  it('never takes an account’s own days for a post the network did not name', async () => {
    const account = await onX();
    await SocialPostInsightModel.create({ account_id: account, external_id: '', platform: 'X', campaign_id: '', day: '2026-11-30', figures: { views: 9000 }, gaps: {}, read_at: NOW });
    await synced(account, '77');
    const [insight] = await look(await posted([out(account, '', { permalink: '', published_at: null })]));
    expect(figure(insight, 'VIEWS')).toMatchObject({ value: null, gap: 'NO_POST_ID' });
    expect(insight).toMatchObject({ synced_post_id: null, read_at: null, permalink: '', published_at: hoursAgo(5).toISOString() });
    expect(network).not.toHaveBeenCalled();
  });

  it('can be one stored before posts had all they have now', async () => {
    const account = await onX();
    await SocialAccountModel.collection.updateOne({ _id: new Types.ObjectId(account) }, { $unset: { name: '' } });
    const { insertedId } = await SocialScheduledPostModel.collection.insertOne({ text: 'Old', status: 'PUBLISHED', updated_at: hoursAgo(30), targets: [{ account_id: account, platform: 'X', status: 'PUBLISHED' }] });
    const [insight] = await look(String(insertedId));
    expect(insight).toMatchObject({ account_name: '', permalink: '', published_at: hoursAgo(30).toISOString(), synced_post_id: null, deleted_at: null });
    expect(figure(insight, 'VIEWS')?.gap).toBe('NO_POST_ID');
  });

  it('is refused when there is no such post', async () => {
    await expect(look('nope')).rejects.toThrow('Post not found');
    await expect(look(new Types.ObjectId().toHexString())).rejects.toThrow('Post not found');
  });
});

describe('a post of a campaign', () => {
  it('is kept in the campaign’s name, and a snapshot the campaign made stays the campaign’s', async () => {
    const account = await onX();
    const campaign = await campaignOf({ channel: 'X' });
    const id = await posted([out(account, '11')], { campaign_id: campaign.campaign_id });
    tells('11', 100);
    await look(id);
    expect((await snapshots()).map((one) => one.campaign_id)).toEqual([campaign.campaign_id]);

    // The same post opened as the one the sync read back, where no campaign is known.
    const syncedId = await synced(account, '11');
    tells('11', 120);
    await socialPostInsights({ kind: 'PUBLISHED', id: syncedId, refresh: true }, minutesOn(5));
    expect((await snapshots()).map((one) => [one.campaign_id, one.figures.views])).toEqual([[campaign.campaign_id, 120]]);
  });

  it('is shown although its campaign is gone, or was kept before anybody looked for deleted posts', async () => {
    const account = await onX();
    const id = await posted([out(account, '11')], { campaign_id: 'no-such-campaign' });
    tells('11', 100);
    expect((await look(id))[0]).toMatchObject({ deleted_at: null, read_at: NOW.toISOString() });

    const campaign = await campaignOf({ channel: 'X', published: [published({ post_id: id, account_id: account })] });
    await MarketingSocialCampaignModel.collection.updateOne({ _id: campaign._id }, { $unset: { 'published.0.gone_at': '' } });
    await SocialScheduledPostModel.updateOne({ _id: id }, { $set: { campaign_id: campaign.campaign_id } });
    expect((await look(id))[0].deleted_at).toBeNull();
  });

  it('says when it was noticed to be gone, and is not asked about any more', async () => {
    const account = await onX();
    const campaign = await campaignOf({ channel: 'X' });
    const id = await posted([out(account, '11')], { campaign_id: campaign.campaign_id });
    const other = new Types.ObjectId().toHexString();
    await campaignOf({ channel: 'X', published: [published({ post_id: id, account_id: account, gone_at: hoursAgo(9) })] });
    expect((await look(id))[0].deleted_at).toBeNull();
    cache.clear();
    network.mockReset();

    const mine = await campaignOf({
      channel: 'X',
      published: [published({ post_id: other, account_id: account, gone_at: hoursAgo(8) }), published({ post_id: id, account_id: account, external_id: '11', gone_at: hoursAgo(2) })],
    });
    await SocialScheduledPostModel.updateOne({ _id: id }, { $set: { campaign_id: mine.campaign_id } });
    const [insight] = await look(id, minutesOn(20));
    expect(insight.deleted_at).toBe(hoursAgo(2).toISOString());
    expect(figure(insight, 'VIEWS')).toMatchObject({ gap: 'POST_NOT_FOUND', why: 'X no longer has this post.' });
    expect(network).not.toHaveBeenCalled();
  });
});

describe('a post read back from a network', () => {
  it('is asked about by the network’s own id of it', async () => {
    const account = await onX({ name: 'Duncit on X' });
    const id = await synced(account, '33');
    tells('33', 60);
    const [insight] = await socialPostInsights({ kind: 'PUBLISHED', id }, NOW);
    expect(query(0).ids).toBe('33');
    expect(insight).toMatchObject({ account_name: 'Duncit on X', synced_post_id: id, permalink: 'https://x.com/p', published_at: hoursAgo(5).toISOString() });
    expect(figure(insight, 'VIEWS')?.value).toBe(60);
  });

  it('puts the views it read on the synced post, where the posts table and Analytics read them', async () => {
    const account = await onX();
    const id = await synced(account, '33');
    expect((await SocialPostModel.findById(id).lean())?.views).toBeNull();
    tells('33', 60);
    await socialPostInsights({ kind: 'PUBLISHED', id }, NOW);
    expect((await SocialPostModel.findById(id).lean())?.views).toBe(60);
  });

  it('need not have an address', async () => {
    const account = await onX();
    const id = await synced(account, '33');
    await SocialPostModel.collection.updateOne({ _id: new Types.ObjectId(id) }, { $unset: { permalink: '' } });
    tells('33', 60);
    expect((await socialPostInsights({ kind: 'PUBLISHED', id }, NOW))[0].permalink).toBe('');
  });

  it('is refused when there is no such post', async () => {
    await expect(socialPostInsights({ kind: 'PUBLISHED', id: 'nope' })).rejects.toThrow('Post not found');
    await expect(socialPostInsights({ kind: 'PUBLISHED', id: new Types.ObjectId().toHexString() })).rejects.toThrow('Post not found');
  });
});

describe('who may see it', () => {
  const ask = socialPostInsightsResolvers.Query.socialPostInsights;

  it.each(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR'])('is whoever may open the calendar’s posts: %s', async (role) => {
    const id = await posted([], { status: 'DRAFT', published_at: null });
    expect(await ask({}, { kind: 'PLANNED', id }, makeContext({ roles: [role] }))).toEqual([]);
  });

  it('is nobody else', () => {
    expect(() => ask({}, { kind: 'PLANNED', id: 'p1' }, makeContext({ roles: ['USER'] }))).toThrow(/access denied/i);
    expect(() => ask({}, { kind: 'PLANNED', id: 'p1' }, makeContext({ roles: ['CRM_MANAGER'] }))).toThrow(/access denied/i);
  });
});
