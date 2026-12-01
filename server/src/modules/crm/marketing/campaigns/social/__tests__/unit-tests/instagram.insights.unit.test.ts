/**
 * Instagram's insights: what is asked of each kind of media and on which host,
 * what is made of the answer, and what is said when Instagram gives none.
 */
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

import { instagramInsights } from '../../insights/instagram.insights';
import { SOCIAL_METRICS } from '../../insights/insight.types';
import { NOW, account, answer, asked, hoursAgo, metaError, metric, network, of, paths, post, query, refuse, silence, unexplained } from '../fakeNetwork';

const GRANTED = ['instagram_basic', 'instagram_manage_insights'];
const ig = (scopes: readonly string[] = GRANTED) => account('INSTAGRAM', scopes, { meta: { login: 'FACEBOOK' } });
const look = (posts: Parameters<typeof instagramInsights.lookUp>[1], open = ig()) => instagramInsights.lookUp(open, posts);
const read = (posts: Parameters<typeof instagramInsights.readPostInsights>[1], open = ig()) => instagramInsights.readPostInsights(open, posts, NOW);

beforeEach(() => network.mockReset());

describe('a feed post', () => {
  it('reads its counts off the media and the rest off its insights', async () => {
    answer({ media_product_type: 'FEED', like_count: 12, comments_count: 3 });
    answer({
      data: [metric('views', 900), metric('reach', 640), metric('shares', 4), metric('total_interactions', 26), metric('likes', 9), metric('comments', 2), metric('saved', 7), metric('profile_visits', 5), metric('follows', 1)],
    });
    const { figures, gaps } = of(await read([post('111')]), '111');
    expect(paths()).toEqual(['/v23.0/111', '/v23.0/111/insights']);
    expect(asked()[0].host).toBe('graph.facebook.com');
    expect(query(0)).toEqual({ fields: 'media_product_type,like_count,comments_count', access_token: 'tok' });
    expect(query(1).metric).toBe('views,reach,shares,total_interactions,likes,comments,saved,profile_visits,follows');
    // The media's own counts are current, so they win over its insights.
    expect(figures).toEqual({ views: 900, reach: 640, shares: 4, engagement: 26, likes: 12, comments: 3, saves: 7, profile_visits: 5, follows: 1 });
    expect(gaps).toMatchObject({ link_clicks: 'NOT_SUPPORTED', watch_time_s: 'NOT_SUPPORTED', video_views: 'NOT_SUPPORTED', post_clicks: 'NOT_SUPPORTED' });
  });

  it('falls back on its insights for counts the owner hides', async () => {
    answer({ media_product_type: 'FEED', comments_count: 3 });
    answer({ data: [metric('likes', 9)] });
    expect(of(await read([post('111')]), '111').figures).toMatchObject({ likes: 9, comments: 3 });
  });

  it('is read on Instagram’s own host when it was connected through the retired Instagram Login', async () => {
    answer({ media_product_type: 'FEED', like_count: 1, comments_count: 0 });
    answer({ data: [] });
    await read([post('111')], account('INSTAGRAM', ['instagram_business_manage_insights']));
    expect(asked().map((url) => url.host)).toEqual(['graph.instagram.com', 'graph.instagram.com']);
  });

  it('takes a kind of media it does not know for a feed post', async () => {
    answer({ like_count: 1, comments_count: 1 });
    answer({ data: [metric('reach', 5)] });
    expect(of(await read([post('111')]), '111').figures).toMatchObject({ likes: 1, reach: 5 });
  });
});

describe('a reel', () => {
  it('reads its plays and how long it was watched, in seconds', async () => {
    answer({ media_product_type: 'REELS', like_count: 40, comments_count: 6 });
    answer({ data: [metric('views', 5000), metric('reach', 4100), metric('ig_reels_avg_watch_time', 6500), metric('ig_reels_video_view_total_time', 32_500_000), metric('saved', 11), metric('shares', 9)] });
    const { figures, gaps } = of(await read([post('222', { media_type: 'VIDEO' })]), '222');
    expect(figures).toMatchObject({ views: 5000, video_views: 5000, avg_watch_s: 6.5, watch_time_s: 32_500, saves: 11 });
    // Instagram gave no total of its own.
    expect(figures.engagement).toBe(40 + 6 + 9 + 11);
    expect(gaps).toMatchObject({ follows: 'NOT_SUPPORTED', profile_visits: 'NOT_SUPPORTED' });
  });
});

describe('a story', () => {
  const story = (hours: number) => post('333', { post_type: 'STORY', published_at: hoursAgo(hours) });

  it('reads its replies and link taps while it is up', async () => {
    answer({ media_product_type: 'STORY', like_count: 2, comments_count: 0 });
    answer({ data: [metric('views', 80), metric('reach', 61), metric('replies', 3), metric('link_clicks', 8), metric('shares', 1), metric('follows', 2), metric('profile_visits', 4)] });
    const { figures, gaps } = of(await read([story(6)]), '333');
    expect(query(1).metric).toBe('views,reach,shares,total_interactions,profile_visits,follows,replies,link_clicks');
    expect(figures).toMatchObject({ views: 80, reach: 61, comments: 3, link_clicks: 8, follows: 2, profile_visits: 4 });
    expect(gaps).toMatchObject({ likes: 'NOT_SUPPORTED', saves: 'NOT_SUPPORTED' });
  });

  it('says too few people saw it', async () => {
    answer({ media_product_type: 'STORY' });
    refuse(400, metaError(10, '(#10) Not enough viewers for the media to show insights'));
    expect(of(await read([story(2)]), '333').gaps).toMatchObject({ views: 'NOT_ENOUGH_DATA', comments: 'NOT_ENOUGH_DATA' });
  });

  it('is not asked about once its day is over', async () => {
    const { figures, gaps } = of(await read([story(25)]), '333');
    expect(network).not.toHaveBeenCalled();
    expect(figures).toEqual({});
    expect(gaps).toMatchObject({ views: 'TOO_OLD', engagement: 'TOO_OLD' });
  });
});

describe('what cannot be read', () => {
  it('does not ask for insights the connection was never given, and still reads the counts', async () => {
    answer({ media_product_type: 'FEED', like_count: 8, comments_count: 1 });
    const { figures, gaps } = of(await read([post('111')], ig(['instagram_basic'])), '111');
    expect(network).toHaveBeenCalledTimes(1);
    expect(figures).toEqual({ likes: 8, comments: 1, engagement: 9 });
    expect(gaps).toMatchObject({ reach: 'MISSING_PERMISSION', views: 'MISSING_PERMISSION', saves: 'MISSING_PERMISSION' });
  });

  it('says so when Instagram refuses a permission it was thought to have', async () => {
    answer({ media_product_type: 'FEED', like_count: 8, comments_count: 1 });
    refuse(400, metaError(10, 'Application does not have permission for this action'));
    expect(of(await read([post('111')]), '111').gaps.reach).toBe('MISSING_PERMISSION');
  });

  it('loses one metric and not the post when Meta withdraws it', async () => {
    answer({ media_product_type: 'REELS', like_count: 1, comments_count: 1 });
    refuse(400, metaError(100, 'metric[5] must be one of the following values'));
    for (const name of ['views', 'reach', 'shares', 'total_interactions', 'likes', 'comments', 'saved']) answer({ data: [metric(name, 2)] });
    refuse(400, metaError(100));
    answer({ data: [metric('ig_reels_video_view_total_time', 9000)] });
    const { figures, gaps } = of(await read([post('222', { media_type: 'VIDEO' })]), '222');
    expect(figures).toMatchObject({ views: 2, watch_time_s: 9 });
    expect(gaps.avg_watch_s).toBe('NOT_SUPPORTED');
  });

  it('leaves the rest alone once Instagram says it is asked too often', async () => {
    answer({ media_product_type: 'FEED', like_count: 1, comments_count: 1 });
    refuse(400, metaError(4, 'Application request limit reached'));
    const readings = await read([post('111'), post('112'), post('113')]);
    expect(network).toHaveBeenCalledTimes(2);
    expect(of(readings, '111').gaps.reach).toBe('RATE_LIMITED');
    expect(of(readings, '113').gaps).toMatchObject({ likes: 'RATE_LIMITED', reach: 'RATE_LIMITED' });
  });

  it('says a deleted post is gone, a post with no id was never named, and reads the one after them', async () => {
    refuse(400, metaError(100, 'Unsupported get request', { error_subcode: 33 }));
    answer({ media_product_type: 'FEED', like_count: 5, comments_count: 0 });
    answer({ data: [] });
    const readings = await read([post('111'), post('not-an-id'), post('112')]);
    expect(of(readings, '111').gaps.likes).toBe('POST_NOT_FOUND');
    expect(of(readings, 'not-an-id').gaps.likes).toBe('NO_POST_ID');
    expect(of(readings, '112').figures.likes).toBe(5);
    for (const id of ['111', 'not-an-id', '112']) expect(unexplained(of(readings, id), SOCIAL_METRICS)).toEqual([]);
  });

  it('is unavailable when there is no answer, or one that is not an answer', async () => {
    silence();
    answer('<html>');
    answer(new Error('not json'));
    const readings = await read([post('111'), post('112')]);
    expect(of(readings, '111').gaps.likes).toBe('UNAVAILABLE');
    expect(of(readings, '112').gaps).toMatchObject({ likes: 'NOT_YET', reach: 'NOT_YET' });
  });
});

describe('the account by the day', () => {
  const days = [
    { key: '2026-11-28', start: new Date('2026-11-27T18:30:00Z'), end: new Date('2026-11-28T18:30:00Z') },
    { key: '2026-11-29', start: new Date('2026-11-28T18:30:00Z'), end: new Date('2026-11-29T18:30:00Z') },
  ];
  const total = (name: string, value: number) => ({ name, period: 'day', total_value: { value } });

  it('asks for each day in the admin’s zone', async () => {
    answer({ data: [total('views', 300), total('reach', 210), total('total_interactions', 40), total('profile_links_taps', 6)] });
    answer({ data: [total('views', 90)] });
    const readings = await instagramInsights.readAccountInsights(ig(), days);
    expect(paths()).toEqual(['/v23.0/9001/insights', '/v23.0/9001/insights']);
    expect(query(0)).toMatchObject({
      metric: 'views,reach,total_interactions,profile_links_taps',
      metric_type: 'total_value',
      period: 'day',
      since: String(days[0].start.getTime() / 1000),
      until: String(days[0].end.getTime() / 1000 - 1),
    });
    expect(of(readings, '2026-11-28').figures).toEqual({ views: 300, reach: 210, engagement: 40, link_clicks: 6 });
    expect(of(readings, '2026-11-28').gaps).toMatchObject({ profile_visits: 'NOT_SUPPORTED', follows: 'NOT_SUPPORTED' });
    expect(of(readings, '2026-11-29')).toMatchObject({ figures: { views: 90 }, gaps: { reach: 'NOT_YET' } });
  });

  it('is not asked without the permission', async () => {
    const readings = await instagramInsights.readAccountInsights(ig(['instagram_basic']), days);
    expect(network).not.toHaveBeenCalled();
    expect(of(readings, '2026-11-29').gaps).toMatchObject({ views: 'MISSING_PERMISSION', profile_visits: 'NOT_SUPPORTED' });
  });
});

describe('looking for a post', () => {
  it('asks for each by its id, and tells there from gone', async () => {
    answer({ id: '111' });
    refuse(400, metaError(100, 'Unsupported get request', { error_subcode: 33 }));
    const found = await look([post('111'), post('not-an-id'), post('112')]);
    expect(paths()).toEqual(['/v23.0/111', '/v23.0/112']);
    expect(query(0)).toEqual({ fields: 'id', access_token: 'tok' });
    expect([...found]).toEqual([['111', 'THERE'], ['112', 'GONE']]);
  });

  it('asks on the host the account was connected on', async () => {
    answer({ id: '111' });
    await look([post('111')], account('INSTAGRAM'));
    expect(asked()[0].host).toBe('graph.instagram.com');
  });
});
