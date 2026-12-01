/**
 * A Facebook Page's insights: a post's own, a video's through the post Facebook
 * wraps round it, and the Page's by the day — with the metrics Meta has left.
 */
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

import { facebookInsights } from '../../insights/facebook.insights';
import { ACCOUNT_METRICS, SOCIAL_METRICS } from '../../insights/insight.types';
import { NOW, account, answer, metaError, metric, network, of, paths, post, query, refuse, silence, unexplained } from '../fakeNetwork';

const GRANTED = ['pages_read_engagement', 'read_insights'];
const page = (scopes: readonly string[] = GRANTED) => account('FACEBOOK', scopes, { external_id: '500' });
const read = (posts: Parameters<typeof facebookInsights.readPostInsights>[1], open = page()) => facebookInsights.readPostInsights(open, posts, NOW);

const counts = { reactions: { summary: { total_count: 30 } }, comments: { summary: { total_count: 4 } }, shares: { count: 6 } };
const insights = (more: unknown[] = []) => ({ data: [metric('post_media_view', 2400), metric('post_total_media_view_unique', 1900), metric('post_clicks', 75), ...more] });
const video = (id: string) => post(id, { media_type: 'VIDEO' });

beforeEach(() => network.mockReset());

describe('a post', () => {
  it('reads its counts, its views and its clicks, links apart', async () => {
    answer(counts);
    answer(insights([metric('post_clicks_by_type', { 'link clicks': 18, 'other clicks': 57 })]));
    const { figures, gaps } = of(await read([post('500_11')]), '500_11');
    expect(paths()).toEqual(['/v23.0/500_11', '/v23.0/500_11/insights']);
    expect(query(0).fields).toBe('reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0),shares');
    expect(query(1).metric).toBe('post_media_view,post_total_media_view_unique,post_clicks,post_clicks_by_type');
    expect(figures).toEqual({ views: 2400, reach: 1900, engagement: 40, likes: 30, comments: 4, shares: 6, link_clicks: 18, post_clicks: 75 });
    expect(gaps).toMatchObject({ saves: 'NOT_SUPPORTED', profile_visits: 'NOT_SUPPORTED', video_views: 'NOT_SUPPORTED', watch_time_s: 'NOT_SUPPORTED' });
  });

  it('counts no link clicks in a breakdown without them, no shares where nobody shared, and no more than that', async () => {
    answer({ reactions: counts.reactions, comments: counts.comments });
    answer(insights([metric('post_clicks_by_type', { 'photo view': 9 })]));
    expect(of(await read([post('500_11')]), '500_11').figures).toMatchObject({ link_clicks: 0, shares: 0 });
  });

  it('does not take a breakdown that is missing or malformed for a zero', async () => {
    answer({});
    answer(insights([metric('post_clicks_by_type', null)]));
    answer(counts);
    answer(insights());
    const readings = await read([post('500_11'), post('500_12')]);
    expect(of(readings, '500_11').gaps).toMatchObject({ link_clicks: 'NOT_YET', likes: 'NOT_YET', comments: 'NOT_YET' });
    expect(of(readings, '500_12').gaps.link_clicks).toBe('NOT_YET');
  });

  it('asks for no insights the connection was never given', async () => {
    answer(counts);
    const { figures, gaps } = of(await read([post('500_11')], page(['pages_read_engagement'])), '500_11');
    expect(network).toHaveBeenCalledTimes(1);
    expect(figures).toEqual({ likes: 30, comments: 4, shares: 6, engagement: 40 });
    expect(gaps).toMatchObject({ views: 'MISSING_PERMISSION', link_clicks: 'MISSING_PERMISSION' });
  });

  it('loses a metric Meta withdrew and keeps the rest', async () => {
    answer(counts);
    refuse(400, metaError(100, '(#100) The value must be a valid insights metric'));
    refuse(400, metaError(100));
    answer({ data: [metric('post_total_media_view_unique', 800)] });
    answer({ data: [metric('post_clicks', 12)] });
    answer({ data: [metric('post_clicks_by_type', { 'link clicks': 2 })] });
    const { figures, gaps } = of(await read([post('500_11')]), '500_11');
    expect(figures).toMatchObject({ reach: 800, post_clicks: 12, link_clicks: 2 });
    expect(gaps.views).toBe('NOT_SUPPORTED');
  });

  it.each([
    ['RATE_LIMITED', 400, metaError(80_001, 'There have been too many calls to this Page account')],
    ['RECONNECT', 400, metaError(190, 'Error validating access token')],
  ])('stops at %s', async (gap, status, body) => {
    refuse(status, body);
    const readings = await read([post('500_11'), post('500_12')]);
    expect(network).toHaveBeenCalledTimes(1);
    expect(of(readings, '500_12').gaps.likes).toBe(gap);
  });

  it('says a deleted post is gone and an unnamed one was never named', async () => {
    refuse(400, metaError(100, 'Object does not exist', { error_subcode: 33 }));
    const readings = await read([post('500_11'), post('??')]);
    expect(of(readings, '500_11').gaps.reach).toBe('POST_NOT_FOUND');
    expect(of(readings, '??').gaps.reach).toBe('NO_POST_ID');
    for (const reading of readings.values()) expect(unexplained(reading, SOCIAL_METRICS)).toEqual([]);
  });
});

describe('a video', () => {
  const posts = { data: [{ id: '500_77', attachments: { data: [{ target: { id: '901' } }, {}] } }, { id: '500_78' }, { attachments: { data: [{ target: { id: '990' } }] } }] };
  const watched = {
    data: [metric('blue_reels_play_count', 4000), metric('post_video_followers', 3), metric('post_video_view_time', 91_000_000), metric('post_video_avg_time_watched', 7_310)],
  };

  it('is counted on the post Facebook made for it, and watched on its own', async () => {
    answer(posts);
    answer(counts);
    answer(insights([metric('post_clicks_by_type', {})]));
    answer(watched);
    const { figures } = of(await read([video('901')]), '901');
    expect(paths()).toEqual(['/v23.0/500/posts', '/v23.0/500_77', '/v23.0/500_77/insights', '/v23.0/901/video_insights']);
    expect(query(0)).toMatchObject({ fields: 'id,attachments{target{id}}', limit: '100' });
    expect(query(3).metric).toBe('blue_reels_play_count,post_video_followers,post_video_view_time,post_video_avg_time_watched');
    expect(figures).toMatchObject({ views: 2400, reach: 1900, likes: 30, shares: 6, link_clicks: 0, video_views: 4000, follows: 3, watch_time_s: 91_000, avg_watch_s: 7.3 });
  });

  it('keeps what the video alone tells when its post is not among the Page’s', async () => {
    answer({ data: [] });
    answer({ likes: { summary: { total_count: 8 } }, comments: { summary: { total_count: 2 } } });
    answer(watched);
    const { figures, gaps } = of(await read([video('902')]), '902');
    expect(paths()).toEqual(['/v23.0/500/posts', '/v23.0/902', '/v23.0/902/video_insights']);
    expect(query(1).fields).toBe('likes.summary(total_count).limit(0),comments.summary(total_count).limit(0)');
    expect(figures).toMatchObject({ likes: 8, comments: 2, engagement: 10, video_views: 4000 });
    expect(gaps).toMatchObject({ views: 'NO_POST_ID', reach: 'NO_POST_ID', post_clicks: 'NO_POST_ID', link_clicks: 'NO_POST_ID', shares: 'NO_POST_ID' });
  });

  it('goes on without the Page’s posts when they cannot be listed, or are not a list', async () => {
    refuse(403, metaError(10));
    answer({});
    answer({ data: [] });
    expect(of(await read([video('903')]), '903').gaps).toMatchObject({ likes: 'NOT_YET', views: 'NO_POST_ID', watch_time_s: 'NOT_YET' });
    network.mockReset();
    answer({});
    silence();
    expect(of(await read([video('904')]), '904').gaps.likes).toBe('UNAVAILABLE');
  });

  it('says the video’s own figures need a permission Meta did not give', async () => {
    answer(posts);
    answer(counts);
    answer(insights([metric('post_clicks_by_type', {})]));
    refuse(403, metaError(283, 'That action requires the extended permission pages_read_engagement'));
    expect(of(await read([video('901')]), '901').gaps).toMatchObject({ video_views: 'MISSING_PERMISSION', avg_watch_s: 'MISSING_PERMISSION' });
  });
});

describe('the Page by the day', () => {
  const day = (key: string) => ({ key, start: new Date(`${key}T00:00:00Z`), end: new Date(`${key}T24:00:00Z`) });
  const days = [day('2026-11-28'), day('2026-11-27')];
  const series = (name: string, ...values: [number, string?][]) => ({ name, period: 'day', values: values.map(([value, end_time]) => ({ value, end_time })) });

  it('gives each value to the day before its end', async () => {
    answer({
      data: [
        series('page_media_view', [10, '2026-11-28T08:00:00+0000'], [20, '2026-11-29T08:00:00+0000']),
        series('page_views_total', [4, '2026-11-29T08:00:00+0000']),
        series('page_total_actions', [1, 'one day'], [2]),
      ],
    });
    const readings = await facebookInsights.readAccountInsights(page(), days);
    expect(query(0)).toMatchObject({
      metric: 'page_media_view,page_total_media_view_unique,page_post_engagements,page_views_total,page_total_actions,page_daily_follows_unique',
      period: 'day',
      since: '2026-11-27',
      until: '2026-11-29',
    });
    expect(of(readings, '2026-11-27')).toMatchObject({ figures: { views: 10 }, gaps: { profile_visits: 'NOT_YET', link_clicks: 'NOT_YET', reach: 'NOT_YET' } });
    expect(of(readings, '2026-11-28').figures).toEqual({ views: 20, profile_visits: 4 });
    for (const reading of readings.values()) expect(unexplained(reading, ACCOUNT_METRICS)).toEqual([]);
  });

  it('says the same of every day when Facebook refuses, and asks nothing without the permission', async () => {
    refuse(400, metaError(80_001));
    expect(of(await facebookInsights.readAccountInsights(page(), days), '2026-11-28').gaps.views).toBe('RATE_LIMITED');
    network.mockReset();
    expect(of(await facebookInsights.readAccountInsights(page(['pages_read_engagement']), days), '2026-11-28').gaps.views).toBe('MISSING_PERMISSION');
    expect(network).not.toHaveBeenCalled();
  });
});

describe('looking for a post', () => {
  it('asks for each by its id, and tells there from gone', async () => {
    answer({ id: '500_11' });
    refuse(400, metaError(100, 'Unsupported get request', { error_subcode: 33 }));
    const found = await facebookInsights.lookUp(page(), [post('500_11'), post('not-an-id'), video('700')]);
    expect(paths()).toEqual(['/v23.0/500_11', '/v23.0/700']);
    expect(query(0)).toEqual({ fields: 'id', access_token: 'tok' });
    expect([...found]).toEqual([['500_11', 'THERE'], ['700', 'GONE']]);
  });

  it('does not know of one it may not see', async () => {
    refuse(400, metaError(10, '(#10) This endpoint requires the pages_read_engagement permission'));
    expect([...(await facebookInsights.lookUp(page(), [post('500_11')]))]).toEqual([['500_11', 'UNKNOWN']]);
  });
});
