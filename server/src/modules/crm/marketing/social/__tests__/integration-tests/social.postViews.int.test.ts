/**
 * Views Instagram leaves out of its media list: read from the insights of the
 * newest posts a sync brought without them, kept as that day's snapshot and
 * put on the synced post, and filled once from snapshots already kept. A
 * figure nobody gave stays null and one already known is never taken away.
 */
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { NOW, account, answer, metric, network, paths, refuse, metaError } from '../../../campaigns/social/__tests__/fakeNetwork';
import { SocialPostInsightModel } from '../../../campaigns/social/socialPostInsight.model';
import { SocialPostModel } from '../../social.model';
import { backfillPostViews, postsWithoutViews, readRecentViews, recordPostViews, viewsOf } from '../../social.postViews';
import type { FetchedPost } from '../../social.types';

const DAY = 86_400_000;
const GRANTED = ['instagram_basic', 'instagram_manage_insights'];
const ig = () => account('INSTAGRAM', GRANTED, { meta: { login: 'FACEBOOK' } });

const accountId = () => new Types.ObjectId().toHexString();
const daysAgo = (days: number): Date => new Date(NOW.getTime() - days * DAY);

const fetched = (external_id: string, over: Partial<FetchedPost> = {}): FetchedPost => ({
  external_id,
  text: 'Pets of Pune',
  media_url: '',
  permalink: `https://instagram.com/p/${external_id}`,
  published_at: daysAgo(1),
  likes: 40,
  comments: 6,
  shares: 0,
  views: null,
  ...over,
});

/** A post as the sync stored it. */
const synced = (account_id: string, external_id: string, views: number | null = null) =>
  SocialPostModel.create({ account_id, platform: 'INSTAGRAM', external_id, published_at: daysAgo(1), views });

const viewsOn = async (account_id: string, external_id: string) => (await SocialPostModel.findOne({ account_id, external_id }).lean())?.views;

/** Instagram's two answers about a Reel: the media, then its insights. */
function reelTells(views: number): void {
  answer({ media_product_type: 'REELS', like_count: 40, comments_count: 6 });
  answer({ data: [metric('views', views), metric('reach', 4100), metric('shares', 9), metric('saved', 11)] });
}

beforeEach(() => network.mockReset());

describe('viewsOf', () => {
  it('takes the views, then a Reel’s plays, and is null when neither was given', () => {
    expect(viewsOf({ views: 900, video_views: 12 })).toBe(900);
    expect(viewsOf({ video_views: 12 })).toBe(12);
    expect(viewsOf({ views: 0 })).toBe(0);
    expect(viewsOf({ likes: 3 })).toBeNull();
  });
});

describe('postsWithoutViews', () => {
  it('picks the ten newest posts of the last thirty days the list gave no views for', () => {
    const posts = [
      ...Array.from({ length: 12 }, (_one, i) => fetched(`new-${i}`, { published_at: daysAgo(i + 1) })),
      fetched('counted', { views: 50, published_at: daysAgo(0.5) }),
      fetched('old', { published_at: daysAgo(31) }),
      fetched('', { published_at: daysAgo(0.1) }),
    ];
    expect(postsWithoutViews(posts, NOW).map((post) => post.external_id)).toEqual(Array.from({ length: 10 }, (_one, i) => `new-${i}`));
  });
});

describe('recordPostViews', () => {
  it('puts the views on the synced post', async () => {
    const id = accountId();
    await synced(id, '111');
    await recordPostViews(id, '111', { views: 900 });
    expect(await viewsOn(id, '111')).toBe(900);
  });

  it('writes nothing when the read gave no views, or there is no post id', async () => {
    const id = accountId();
    await synced(id, '111', 70);
    await recordPostViews(id, '111', { likes: 3 });
    await recordPostViews(id, '', { views: 5 });
    expect(await viewsOn(id, '111')).toBe(70);
  });
});

describe('readRecentViews', () => {
  it('reads a Reel’s views, keeps them as the day’s snapshot and puts them on the post', async () => {
    const id = accountId();
    await synced(id, '222');
    reelTells(5000);

    await readRecentViews(id, 'INSTAGRAM', ig(), [fetched('222')], NOW);

    expect(paths()).toEqual(['/v23.0/222', '/v23.0/222/insights']);
    expect(await viewsOn(id, '222')).toBe(5000);
    const snapshot = await SocialPostInsightModel.findOne({ account_id: id, external_id: '222' }).lean();
    expect(snapshot).toMatchObject({ platform: 'INSTAGRAM', day: '2026-11-30', campaign_id: '', figures: { views: 5000, video_views: 5000, reach: 4100 } });
    expect(snapshot?.read_at).toEqual(NOW);
  });

  it('asks nothing when every post came with views', async () => {
    await readRecentViews(accountId(), 'INSTAGRAM', ig(), [fetched('333', { views: 12 })], NOW);
    expect(network).not.toHaveBeenCalled();
  });

  it('keeps no snapshot and leaves the post’s views unknown when Instagram gives no figures', async () => {
    const id = accountId();
    await synced(id, '444');
    refuse(400, metaError(100, 'Unsupported get request'));

    await readRecentViews(id, 'INSTAGRAM', ig(), [fetched('444')], NOW);

    expect(await viewsOn(id, '444')).toBeNull();
    expect(await SocialPostInsightModel.countDocuments({ account_id: id })).toBe(0);
  });

  it('keeps a read that has figures but no views yet, and leaves the post’s views unknown', async () => {
    const id = accountId();
    await synced(id, '777');
    // Instagram answers for the media but has not counted its views yet.
    answer({ media_product_type: 'FEED', like_count: 3, comments_count: 1 });
    answer({ data: [] });

    await readRecentViews(id, 'INSTAGRAM', ig(), [fetched('777')], NOW);

    expect(await viewsOn(id, '777')).toBeNull();
    const snapshot = await SocialPostInsightModel.findOne({ account_id: id, external_id: '777' }).lean();
    expect(snapshot?.figures).toMatchObject({ likes: 3, comments: 1 });
    expect(snapshot?.gaps).toMatchObject({ views: 'NOT_YET' });
  });

  it('puts each post’s own views on it when several are read at once', async () => {
    const id = accountId();
    await Promise.all([synced(id, '801'), synced(id, '802')]);
    reelTells(100);
    reelTells(200);

    await readRecentViews(id, 'INSTAGRAM', ig(), [fetched('801', { published_at: daysAgo(1) }), fetched('802', { published_at: daysAgo(2) })], NOW);

    expect(await viewsOn(id, '801')).toBe(100);
    expect(await viewsOn(id, '802')).toBe(200);
  });

  it('never makes the sync fail: a failed write is logged', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    jest.spyOn(SocialPostInsightModel, 'bulkWrite').mockRejectedValueOnce(new Error('write refused'));
    const id = accountId();
    reelTells(10);

    await expect(readRecentViews(id, 'INSTAGRAM', ig(), [fetched('555')], NOW)).resolves.toBeUndefined();

    expect(warn).toHaveBeenCalledWith('social-accounts', 'readRecentViews', expect.objectContaining({ account_id: id }));
    warn.mockRestore();
  });

  it('reads as of now when no time is given', async () => {
    const id = accountId();
    await synced(id, '666');
    reelTells(7);
    await readRecentViews(id, 'INSTAGRAM', ig(), [fetched('666', { published_at: new Date(Date.now() - DAY) })]);
    expect(await viewsOn(id, '666')).toBe(7);
  });
});

describe('backfillPostViews', () => {
  const snapshot = (account_id: string, external_id: string, day: string, figures: Record<string, number>) =>
    SocialPostInsightModel.create({ account_id, platform: 'INSTAGRAM', external_id, day, figures, gaps: {}, read_at: NOW });

  it('fills each post that has none from its latest snapshot with views, and nothing else', async () => {
    const id = accountId();
    await Promise.all([synced(id, 'a'), synced(id, 'b'), synced(id, 'c', 300), synced(id, 'd')]);
    await Promise.all([
      snapshot(id, 'a', '2026-11-28', { views: 100 }),
      snapshot(id, 'a', '2026-11-29', { views: 150 }),
      snapshot(id, 'a', '2026-11-30', { likes: 9 }),
      snapshot(id, 'b', '2026-11-29', { video_views: 40 }),
      snapshot(id, 'c', '2026-11-30', { views: 999 }),
      // The account's own day, which is no post's.
      snapshot(id, '', '2026-11-30', { views: 5000 }),
    ]);

    expect(await backfillPostViews()).toBe(2);

    expect(await viewsOn(id, 'a')).toBe(150);
    expect(await viewsOn(id, 'b')).toBe(40);
    expect(await viewsOn(id, 'c')).toBe(300);
    expect(await viewsOn(id, 'd')).toBeNull();
    // A second run finds nothing left to do.
    expect(await backfillPostViews()).toBe(0);
  });

  it('does nothing when no snapshot has views', async () => {
    await SocialPostInsightModel.deleteMany({});
    expect(await backfillPostViews()).toBe(0);
  });
});
