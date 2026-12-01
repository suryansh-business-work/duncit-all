/**
 * YouTube's two APIs: counts as they stand from the Data API, the rest from an
 * Analytics report — for the channels that granted it, on a project that has it on.
 */
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

import { YOUTUBE_ANALYTICS_SCOPE, YOUTUBE_SCOPES } from '../../../../social/providers/youtube';
import { ACCOUNT_METRICS, SOCIAL_METRICS } from '../../insights/insight.types';
import { youtubeInsights } from '../../insights/youtube.insights';
import { NOW, account, answer, asked, header, hoursAgo, network, of, post, query, refuse, silence, unexplained } from '../fakeNetwork';

const channel = (scopes: readonly string[] = YOUTUBE_SCOPES) => account('YOUTUBE', scopes);
const read = (posts: Parameters<typeof youtubeInsights.readPostInsights>[1], open = channel()) => youtubeInsights.readPostInsights(open, posts, NOW);
const video = (id: string, hours = 50) => post(id, { media_type: 'VIDEO', published_at: hoursAgo(hours) });

const statistics = (id: string, viewCount: string, likeCount?: string, commentCount?: string) => ({ id, statistics: { viewCount, likeCount, commentCount } });
const columns = (...names: string[]) => names.map((name) => ({ name }));
const REPORT = ['shares', 'videosAddedToPlaylists', 'subscribersGained', 'estimatedMinutesWatched', 'averageViewDuration'];

const apiOff = { error: { code: 403, message: 'YouTube Analytics API has not been used in project 42 before or it is disabled. Enable it by visiting …' } };
const noScope = { error: { code: 403, message: 'Request had insufficient authentication scopes.' } };

beforeEach(() => network.mockReset());

describe('videos', () => {
  it('asks Connect for the analytics permission', () => expect(YOUTUBE_SCOPES).toContain(YOUTUBE_ANALYTICS_SCOPE));

  it('reads several at once, each row by the video it names', async () => {
    answer({ items: [statistics('aaa', '1200', '80', '9'), statistics('bbb', '40', '2', '0')] });
    answer({ columnHeaders: columns('video', ...REPORT), rows: [['bbb', 1, 0, 2, 30, 45], ['aaa', 12, 4, 6, 900, 61.5]] });
    const readings = await read([video('aaa', 80), video('bbb', 20)]);
    const [data, report] = asked();
    expect(`${data.origin}${data.pathname}`).toBe('https://www.googleapis.com/youtube/v3/videos');
    expect(query(0)).toEqual({ part: 'statistics', id: 'aaa,bbb' });
    expect(`${report.origin}${report.pathname}`).toBe('https://youtubeanalytics.googleapis.com/v2/reports');
    // A day before the oldest went out: YouTube's days are the Pacific's.
    expect(query(1)).toEqual({ ids: 'channel==MINE', startDate: '2026-11-26', endDate: '2026-11-30', metrics: REPORT.join(','), filters: 'video==aaa,bbb', dimensions: 'video' });
    expect(header(1, 'Authorization')).toBe('Bearer tok');
    expect(of(readings, 'aaa').figures).toEqual({ views: 1200, video_views: 1200, likes: 80, comments: 9, shares: 12, saves: 4, follows: 6, watch_time_s: 54_000, avg_watch_s: 61.5, engagement: 105 });
    expect(of(readings, 'bbb').figures).toMatchObject({ views: 40, watch_time_s: 1800 });
    expect(of(readings, 'aaa').gaps).toMatchObject({ reach: 'NOT_SUPPORTED', link_clicks: 'NOT_SUPPORTED', profile_visits: 'NOT_SUPPORTED' });
  });

  it('reads one alone, whose report names no video', async () => {
    answer({ items: [statistics('aaa', '5')] });
    answer({ columnHeaders: columns(...REPORT), rows: [[0, 0, 0, 2, 12]] });
    const { figures, gaps } = of(await read([video('aaa')]), 'aaa');
    expect(query(1)).not.toHaveProperty('dimensions');
    expect(figures).toMatchObject({ views: 5, shares: 0, watch_time_s: 120, avg_watch_s: 12 });
    // Counts the owner hides are left out, and are not zeros.
    expect(gaps).toMatchObject({ likes: 'NOT_YET', comments: 'NOT_YET' });
  });

  it('takes fifty ids at a time', async () => {
    const ids = Array.from({ length: 51 }, (_one, index) => `v${index}`);
    answer({ items: [statistics('v0', '1')] });
    answer({ columnHeaders: [], rows: [] });
    answer({ items: [statistics('v50', '9')] });
    const readings = await read(ids.map((id) => video(id)));
    const pages = asked().filter((url) => url.pathname.endsWith('/videos'));
    expect(pages.map((url) => url.searchParams.get('id')?.split(',').length)).toEqual([50, 1]);
    expect(of(readings, 'v50').figures.views).toBe(9);
    expect(of(readings, 'v7').gaps).toMatchObject({ views: 'POST_NOT_FOUND', watch_time_s: 'NOT_YET' });
  });

  it('keeps the counts when the report is refused, saying why', async () => {
    answer({ items: [statistics('aaa', '5', '1', '1')] });
    refuse(403, apiOff);
    answer({ items: [statistics('aaa', '5', '1', '1')] });
    refuse(403, noScope);
    const off = of(await read([video('aaa')]), 'aaa');
    expect(off.figures).toEqual({ views: 5, video_views: 5, likes: 1, comments: 1, engagement: 2 });
    expect(off.gaps).toMatchObject({ watch_time_s: 'API_NOT_ENABLED', shares: 'API_NOT_ENABLED' });
    expect(of(await read([video('aaa')]), 'aaa').gaps.watch_time_s).toBe('MISSING_PERMISSION');
  });

  it('asks for no report of a channel connected before there was a permission for it', async () => {
    answer({ items: [statistics('aaa', '5', '1', '1')] });
    const { figures, gaps } = of(await read([video('aaa')], channel(YOUTUBE_SCOPES.filter((scope) => scope !== YOUTUBE_ANALYTICS_SCOPE))), 'aaa');
    expect(network).toHaveBeenCalledTimes(1);
    expect(figures.views).toBe(5);
    expect(gaps).toMatchObject({ watch_time_s: 'MISSING_PERMISSION', follows: 'MISSING_PERMISSION' });
  });

  it('says why there are no counts either', async () => {
    refuse(403, { error: { code: 403, message: 'The request cannot be completed because you have exceeded your quota.' } });
    silence();
    const reading = of(await read([video('aaa')]), 'aaa');
    expect(reading).toMatchObject({ figures: {}, gaps: { views: 'RATE_LIMITED', likes: 'RATE_LIMITED', watch_time_s: 'UNAVAILABLE' } });
    expect(unexplained(reading, SOCIAL_METRICS)).toEqual([]);
  });

  it('makes nothing up out of an answer that is not one', async () => {
    answer({ items: [{}, { id: 'aaa' }] });
    answer({});
    answer({ items: 'none' });
    answer({ columnHeaders: [{}], rows: 'none' });
    expect(of(await read([video('aaa')]), 'aaa').gaps).toMatchObject({ views: 'NOT_YET', watch_time_s: 'NOT_YET' });
    expect(of(await read([video('aaa')]), 'aaa').gaps).toMatchObject({ views: 'POST_NOT_FOUND', watch_time_s: 'UNAVAILABLE' });
    answer({});
    answer({ columnHeaders: [{}], rows: [[3]] });
    answer({});
    answer({ rows: [[1, 2]] });
    for (let time = 0; time < 2; time += 1) expect(of(await read([video('aaa')]), 'aaa').gaps).toMatchObject({ views: 'POST_NOT_FOUND', watch_time_s: 'NOT_YET' });
  });
});

describe('the channel by the day', () => {
  const day = (key: string) => ({ key, start: new Date(`${key}T00:00:00Z`), end: new Date(`${key}T24:00:00Z`) });
  const days = [day('2026-11-28'), day('2026-11-27')];

  it('reads the days it has, and waits for the ones it does not', async () => {
    answer({ columnHeaders: columns('day', 'views', 'likes', 'comments', 'shares', 'subscribersGained'), rows: [['2026-11-27', 300, 10, 4, 2, 5]] });
    const readings = await youtubeInsights.readAccountInsights(channel(), days);
    expect(query(0)).toEqual({ ids: 'channel==MINE', startDate: '2026-11-27', endDate: '2026-11-28', metrics: 'views,likes,comments,shares,subscribersGained', dimensions: 'day' });
    expect(of(readings, '2026-11-27').figures).toMatchObject({ views: 300, engagement: 16, follows: 5 });
    expect(of(readings, '2026-11-27').gaps).toMatchObject({ reach: 'NOT_SUPPORTED', profile_visits: 'NOT_SUPPORTED' });
    expect(of(readings, '2026-11-28').gaps).toMatchObject({ views: 'NOT_YET', engagement: 'NOT_YET' });
    for (const reading of readings.values()) expect(unexplained(reading, ACCOUNT_METRICS)).toEqual([]);
  });

  it('says why when it has none', async () => {
    refuse(403, apiOff);
    expect(of(await youtubeInsights.readAccountInsights(channel(), days), '2026-11-28').gaps.views).toBe('API_NOT_ENABLED');
    expect(of(await youtubeInsights.readAccountInsights(channel(['youtube.readonly']), days), '2026-11-28').gaps.follows).toBe('MISSING_PERMISSION');
  });
});

describe('looking for a video', () => {
  it('asks for all of them at once, and takes the ones YouTube leaves out for gone', async () => {
    answer({ items: [{ id: 'aaa' }, {}] });
    const found = await youtubeInsights.lookUp(channel(), [video('aaa'), video('bbb')]);
    expect(query(0)).toEqual({ part: 'id', id: 'aaa,bbb' });
    expect([...found]).toEqual([['aaa', 'THERE'], ['bbb', 'GONE']]);
  });

  it('asks about fifty at a time, and one answer missing leaves the others known', async () => {
    const many = Array.from({ length: 51 }, (_one, index) => video(`v${index}`));
    silence();
    answer({});
    const found = await youtubeInsights.lookUp(channel(), many);
    expect(asked()).toHaveLength(2);
    expect([found.get('v0'), found.get('v49'), found.get('v50')]).toEqual(['UNKNOWN', 'UNKNOWN', 'GONE']);
  });
});
