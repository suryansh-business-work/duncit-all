/**
 * Asking the networks: each account with its own access and its own app, what
 * came back kept on the campaign and as the day's snapshot, and an account that
 * cannot be read never in the way of another.
 */
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

import { Types } from 'mongoose';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { DEFAULT_APP_ZONE, setAppTimeSettings } from '@utils/app-time';
import { YOUTUBE_ANALYTICS_SCOPE } from '../../../../social/providers/youtube';
import { SocialAccountModel } from '../../../../social/social.model';
import { sealToken } from '../../../../social/social.tokens';
import type { SocialChannel } from '../../../campaign.types';
import type { MetricGap } from '../../insights/insight.types';
import { lastDays, readAccount, readFigures } from '../../social.reader';
import { SocialPostInsightModel, type SocialPostInsightDoc } from '../../socialPostInsight.model';
import type { PublishedPost } from '../../socialCampaign.model';
import { NOW, answer, asked, header, hoursAgo, network, query, refuse } from '../fakeNetwork';
import { campaignOf, connected, indexesBuilt, published, stored } from '../fixtures';

beforeAll(indexesBuilt, 60_000);

const TOMORROW = new Date(NOW.getTime() + 24 * 3_600_000);
/** Before any clock this runs by. */
const LAPSED = new Date('2026-01-01T00:00:00Z');

const app = (category: 'SOCIAL_X' | 'SOCIAL_YOUTUBE') => EnvEntryModel.create({ name: category, category, is_default: true, config: { client_id: 'id', client_secret: 'shh' } });

const onX = (over: Record<string, unknown> = {}) => connected('X', { access_token: sealToken('x-access'), scopes: ['tweet.read'], ...over });

const campaignOn = (channel: SocialChannel, posts: PublishedPost[]) => campaignOf({ channel, account_ids: [...new Set(posts.map((post) => post.account_id))], published: posts });

/** X's answer about a post: seen so often, liked three times, answered once, passed on three times. */
const tweet = (id: string, views: number) => ({
  id,
  public_metrics: { impression_count: views, like_count: 3, reply_count: 1, retweet_count: 2, quote_count: 1, bookmark_count: 0 },
  non_public_metrics: { url_link_clicks: 5, user_profile_clicks: 4 },
});

/** X's two answers about posts: their counts, then who followed. */
const tells = (...posts: [string, number][]) => {
  answer({ data: posts.map(([id, views]) => tweet(id, views)) });
  answer({ data: posts.map(([id]) => ({ id, follows: 2 })) });
};

const snapshots = () => SocialPostInsightModel.find().sort({ day: 1, external_id: 1 }).lean<SocialPostInsightDoc[]>();

beforeEach(() => {
  network.mockReset();
});

describe('reading a campaign’s posts', () => {
  beforeEach(() => app('SOCIAL_X'));

  it('asks with the account’s own access, and keeps every figure on the campaign and as the day’s', async () => {
    const account = await onX();
    const doc = await campaignOn('X', [published({ account_id: account, external_id: '11' }), published({ account_id: account, external_id: '22' })]);
    tells(['11', 100], ['22', 40]);
    expect(await readFigures(doc.campaign_id, NOW)).toBe(true);
    expect(asked()).toHaveLength(2);
    expect(header(0, 'Authorization')).toBe('Bearer x-access');
    expect(query(0).ids).toBe('11,22');

    const after = await stored(doc.campaign_id);
    expect(after.published.map((post) => [post.external_id, post.figures.views, post.figures.link_clicks, post.read_at])).toEqual([['11', 100, 5, NOW], ['22', 40, 5, NOW]]);
    expect(after).toMatchObject({ figures: { views: 140, likes: 6, comments: 2, shares: 6, saves: 0, engagement: 14, link_clicks: 10, follows: 4 }, gaps: { reach: 'NOT_SUPPORTED' }, figures_at: NOW, reading_at: null });
    // Nobody changed the campaign.
    expect(after.updated_at).toEqual(doc.updated_at);
    expect(await snapshots()).toMatchObject([
      { account_id: account, external_id: '11', platform: 'X', campaign_id: doc.campaign_id, day: '2026-11-30', figures: { views: 100 }, gaps: { reach: 'NOT_SUPPORTED' }, read_at: NOW },
      { account_id: account, external_id: '22', day: '2026-11-30', figures: { views: 40 } },
    ]);
  });

  it('keeps one snapshot of a post a day: the day’s last', async () => {
    const account = await onX();
    const doc = await campaignOn('X', [published({ account_id: account, external_id: '11' })]);
    tells(['11', 100]);
    await readFigures(doc.campaign_id, hoursAgo(4));
    tells(['11', 130]);
    await readFigures(doc.campaign_id, NOW);
    tells(['11', 150]);
    await readFigures(doc.campaign_id, TOMORROW);
    expect((await snapshots()).map((one) => [one.day, one.figures.views])).toEqual([['2026-11-30', 130], ['2026-12-01', 150]]);
  });

  it('keeps what it knows when the network does not answer, and says when it was really read', async () => {
    const account = await onX();
    const doc = await campaignOn('X', [published({ account_id: account, external_id: '11' })]);
    tells(['11', 100]);
    await readFigures(doc.campaign_id, NOW);
    refuse(429, { title: 'Too Many Requests' });
    expect(await readFigures(doc.campaign_id, TOMORROW)).toBe(true);
    const after = await stored(doc.campaign_id);
    expect(after.published[0]).toMatchObject({ figures: { views: 100, follows: 2 }, read_at: NOW });
    expect(after.published[0].gaps).not.toHaveProperty('views');
    expect(after).toMatchObject({ figures: { views: 100 }, figures_at: TOMORROW });
    // A day nothing was heard has no snapshot.
    expect((await snapshots()).map((one) => one.day)).toEqual(['2026-11-30']);
  });

  it('reads one account although another cannot be', async () => {
    const [gone, good] = [await onX({ status: 'EXPIRED' }), await onX()];
    const doc = await campaignOn('X', [published({ account_id: gone, external_id: '11' }), published({ account_id: good, external_id: '22' })]);
    tells(['22', 40]);
    await readFigures(doc.campaign_id, NOW);
    const after = await stored(doc.campaign_id);
    expect(after.published[0]).toMatchObject({ figures: {}, gaps: { views: 'RECONNECT' }, read_at: null });
    expect(after.published[1].figures.views).toBe(40);
    expect(after.figures.views).toBe(40);
    expect((await snapshots()).map((one) => one.external_id)).toEqual(['22']);
  });

  it.each<[string, () => Promise<string> | string, MetricGap]>([
    ['is no longer connected', () => new Types.ObjectId().toHexString(), 'DISCONNECTED'],
    ['was never one', () => 'me', 'DISCONNECTED'],
    ['has to be connected again', () => onX({ status: 'EXPIRED' }), 'RECONNECT'],
    ['has an access that ran out and cannot be renewed', () => onX({ token_expires_at: LAPSED }), 'RECONNECT'],
    ['has an access that does not open', () => onX({ access_token: 'enc:v1:broken' }), 'UNAVAILABLE'],
  ])('says why when the account %s', async (_what, accountId, gap) => {
    const doc = await campaignOn('X', [published({ account_id: await accountId(), external_id: '11' })]);
    await readFigures(doc.campaign_id, NOW);
    const { gaps, figures, published: posts } = await stored(doc.campaign_id);
    expect(posts[0]).toMatchObject({ gaps: { views: gap, link_clicks: gap, reach: 'NOT_SUPPORTED' }, figures: {} });
    expect(gaps.views).toBe(gap);
    expect(figures).toEqual({});
    expect(network).not.toHaveBeenCalled();
  });

  it('says so when the network’s app is not set up', async () => {
    await EnvEntryModel.deleteMany({});
    const doc = await campaignOn('X', [published({ account_id: await onX(), external_id: '11' })]);
    await readFigures(doc.campaign_id, NOW);
    expect((await stored(doc.campaign_id)).gaps.views).toBe('NOT_CONFIGURED');
  });

  it('reads an account through the app it was connected with', async () => {
    const other = await EnvEntryModel.create({ name: 'Another X app', category: 'SOCIAL_X', is_active: false, config: { client_id: 'id', client_secret: 'shh' } });
    const doc = await campaignOn('X', [published({ account_id: await onX({ env_entry_id: other._id }), external_id: '11' })]);
    await readFigures(doc.campaign_id, NOW);
    expect((await stored(doc.campaign_id)).gaps.views).toBe('NOT_CONFIGURED');
  });

  it('renews an access that is about to run out before it asks', async () => {
    const account = await onX({ token_expires_at: LAPSED, refresh_token: sealToken('renew-me') });
    const doc = await campaignOn('X', [published({ account_id: account, external_id: '11' })]);
    answer({ access_token: 'fresh', refresh_token: 'next', expires_in: 7200 });
    tells(['11', 100]);
    await readFigures(doc.campaign_id, NOW);
    expect(header(1, 'Authorization')).toBe('Bearer fresh');
    expect((await stored(doc.campaign_id)).figures.views).toBe(100);
  });

  it('lets an account whose permissions were never written down try', async () => {
    const account = await onX();
    await SocialAccountModel.collection.updateOne({ _id: new Types.ObjectId(account) }, { $unset: { scopes: '' } });
    const doc = await campaignOn('X', [published({ account_id: account, external_id: '11' })]);
    tells(['11', 100]);
    await readFigures(doc.campaign_id, NOW);
    expect((await stored(doc.campaign_id)).published[0].figures.link_clicks).toBe(5);
  });

  it('does not ask about a post the network never named', async () => {
    const account = await onX();
    const alone = await campaignOn('X', [published({ account_id: account, external_id: '' })]);
    await readFigures(alone.campaign_id, NOW);
    expect((await stored(alone.campaign_id)).gaps.views).toBe('NO_POST_ID');
    expect(network).not.toHaveBeenCalled();

    const mixed = await campaignOn('X', [published({ account_id: account, external_id: '' }), published({ account_id: account, external_id: '11' })]);
    tells(['11', 100]);
    await readFigures(mixed.campaign_id, NOW);
    expect(query(0).ids).toBe('11');
    expect((await stored(mixed.campaign_id)).published.map((post) => post.gaps.views ?? post.figures.views)).toEqual(['NO_POST_ID', 100]);
    expect(await snapshots()).toHaveLength(1);
  });

  it('is not yet there, and never gone, of a post the network answers for as if it had none', async () => {
    const doc = await campaignOn('X', [published({ account_id: await onX(), external_id: '11' })]);
    answer({ data: [] });
    await readFigures(doc.campaign_id, NOW);
    expect((await stored(doc.campaign_id)).published[0].gaps).toMatchObject({ views: 'NOT_YET', reach: 'NOT_SUPPORTED' });
  });

  it('is kept of a post that was taken down, which is not asked about again', async () => {
    const account = await onX();
    const down = published({ account_id: account, external_id: '11', figures: { views: 100 }, read_at: hoursAgo(6), gone_at: hoursAgo(1) });
    const doc = await campaignOn('X', [down, published({ account_id: account, external_id: '22' })]);
    tells(['22', 40]);
    await readFigures(doc.campaign_id, NOW);
    expect(query(0).ids).toBe('22');
    const after = await stored(doc.campaign_id);
    expect(after.published[0]).toMatchObject({ figures: { views: 100 }, gaps: { likes: 'POST_NOT_FOUND', reach: 'NOT_SUPPORTED' }, read_at: hoursAgo(6), gone_at: hoursAgo(1) });
    expect(after.figures.views).toBe(140);

    const alone = await campaignOn('X', [down]);
    network.mockClear();
    await readFigures(alone.campaign_id, NOW);
    expect(network).not.toHaveBeenCalled();
  });

  it('is nothing for a campaign nothing of which is out', async () => {
    const doc = await campaignOf({ channel: 'X' });
    expect(await readFigures(doc.campaign_id, NOW)).toBe(true);
    expect(await stored(doc.campaign_id)).toMatchObject({ figures: {}, gaps: {}, figures_at: NOW, reading_at: null });
  });
});

describe('two reads at once', () => {
  beforeEach(() => app('SOCIAL_X'));

  it('never cross: the second leaves it to the first, until the first must have died', async () => {
    const doc = await campaignOn('X', [published({ account_id: await onX(), external_id: '11' })]);
    const locked = await campaignOf({ channel: 'X', published: doc.published, reading_at: hoursAgo(0.1) });
    expect(await readFigures(locked.campaign_id, NOW)).toBe(false);
    expect(network).not.toHaveBeenCalled();
    expect((await stored(locked.campaign_id)).reading_at).toEqual(hoursAgo(0.1));

    const dead = await campaignOf({ channel: 'X', published: doc.published, reading_at: hoursAgo(0.2) });
    tells(['11', 100]);
    expect(await readFigures(dead.campaign_id, NOW)).toBe(true);
    expect((await stored(dead.campaign_id)).reading_at).toBeNull();
  });

  it('leaves no lock behind when it fails', async () => {
    const doc = await campaignOn('X', [published({ account_id: await onX(), external_id: '11' })]);
    tells(['11', 100]);
    const spy = jest.spyOn(SocialPostInsightModel, 'bulkWrite').mockRejectedValueOnce(new Error('the database went away'));
    await expect(readFigures(doc.campaign_id, NOW)).rejects.toThrow('the database went away');
    spy.mockRestore();
    expect((await stored(doc.campaign_id)).reading_at).toBeNull();
  });

  it('is not of a campaign that does not exist', async () => {
    expect(await readFigures('nobody', NOW)).toBe(false);
  });
});

describe('lastDays', () => {
  afterEach(() => setAppTimeSettings({ time_zone: DEFAULT_APP_ZONE }));

  it('are the last whole days in the admin’s zone, oldest first', () => {
    expect(lastDays(NOW)).toEqual([
      { key: '2026-11-27', start: new Date('2026-11-26T18:30:00Z'), end: new Date('2026-11-27T18:30:00Z') },
      { key: '2026-11-28', start: new Date('2026-11-27T18:30:00Z'), end: new Date('2026-11-28T18:30:00Z') },
      { key: '2026-11-29', start: new Date('2026-11-28T18:30:00Z'), end: new Date('2026-11-29T18:30:00Z') },
    ]);
    // Past midnight in Kolkata, and not yet in UTC.
    expect(lastDays(new Date('2026-11-30T19:00:00Z'), 1)[0].key).toBe('2026-11-30');
  });

  it('are whole where a day has an hour more', () => {
    setAppTimeSettings({ time_zone: 'America/New_York' });
    expect(lastDays(new Date('2026-11-02T17:00:00Z'), 2)).toEqual([
      { key: '2026-10-31', start: new Date('2026-10-31T04:00:00Z'), end: new Date('2026-11-01T04:00:00Z') },
      { key: '2026-11-01', start: new Date('2026-11-01T04:00:00Z'), end: new Date('2026-11-02T05:00:00Z') },
    ]);
  });
});

describe('reading an account', () => {
  const channel = (over: Record<string, unknown> = {}) => connected('YOUTUBE', { access_token: sealToken('yt-access'), scopes: [YOUTUBE_ANALYTICS_SCOPE], ...over });
  const columns = ['day', 'views', 'likes', 'comments', 'shares', 'subscribersGained'].map((name) => ({ name }));

  it('keeps each of its last days as the account’s own, and corrects one that was read before', async () => {
    await app('SOCIAL_YOUTUBE');
    const account = await channel();
    answer({ columnHeaders: columns, rows: [['2026-11-27', 50, 4, 1, 0, 2]] });
    await readAccount('YOUTUBE', account, NOW);
    expect(query(0)).toMatchObject({ startDate: '2026-11-27', endDate: '2026-11-29', dimensions: 'day' });
    expect(header(0, 'Authorization')).toBe('Bearer yt-access');
    answer({ columnHeaders: columns, rows: [['2026-11-27', 55, 4, 1, 0, 3], ['2026-11-28', 60, 5, 0, 1, 1]] });
    await readAccount('YOUTUBE', account, NOW);
    expect(await snapshots()).toMatchObject([
      { account_id: account, external_id: '', platform: 'YOUTUBE', campaign_id: '', day: '2026-11-27', figures: { views: 55, engagement: 5, follows: 3 }, gaps: { reach: 'NOT_SUPPORTED' }, read_at: NOW },
      { day: '2026-11-28', figures: { views: 60, engagement: 6, follows: 1 } },
      { day: '2026-11-29', figures: {}, gaps: { views: 'NOT_YET', follows: 'NOT_YET' } },
    ]);
  });

  it('keeps why, for an account that cannot be opened', async () => {
    const account = await channel({ status: 'EXPIRED' });
    await readAccount('YOUTUBE', account, NOW);
    expect((await snapshots()).map((one) => [one.day, one.gaps.views, one.gaps.reach])).toEqual([
      ['2026-11-27', 'RECONNECT', 'NOT_SUPPORTED'],
      ['2026-11-28', 'RECONNECT', 'NOT_SUPPORTED'],
      ['2026-11-29', 'RECONNECT', 'NOT_SUPPORTED'],
    ]);
    expect(network).not.toHaveBeenCalled();
  });
});
