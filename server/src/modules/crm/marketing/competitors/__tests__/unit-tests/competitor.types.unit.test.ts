import { DEFAULT_WEIGHTS, DIMENSIONS, METRIC_KEYS, isHeld, metricsOf, noRead, profileOf, readOf } from '../../competitor.types';
import { dateOf, isVideo, postItem, postMetrics } from '../../readers/reader.posts';

/** The shapes every reader answers in, and the figures of a list of posts. */

const NOW = new Date('2026-12-01T06:00:00Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);

describe('a read', () => {
  it('has every figure, unknown unless it was measured', () => {
    expect(Object.keys(metricsOf())).toEqual([...METRIC_KEYS]);
    expect(metricsOf({ followers: 0, rating: 4.5 })).toMatchObject({ followers: 0, rating: 4.5, members: null });
  });

  it('that worked is OK, or PARTIAL when it says what is missing', () => {
    expect(readOf('PUBLIC_PAGE', { metrics: { pages: 3 }, profile: { name: 'Misfits' } })).toEqual({
      status: 'OK',
      read_by: 'PUBLIC_PAGE',
      message: '',
      profile: { name: 'Misfits', bio: '', picture_url: '', website: '' },
      metrics: metricsOf({ pages: 3 }),
      items: [],
      links: [],
      facts: {},
    });
    expect(readOf('WEB_SEARCH', { message: 'Only what Google shows.' }).status).toBe('PARTIAL');
    expect(readOf('WEB_SEARCH', { message: '' }).status).toBe('OK');
  });

  it('that brought nothing back says why and holds nothing', () => {
    expect(noRead('UNREADABLE', 'WHATSAPP', 'Not a member.')).toEqual({
      status: 'UNREADABLE',
      read_by: 'WHATSAPP',
      message: 'Not a member.',
      profile: profileOf(),
      metrics: metricsOf(),
      items: [],
      links: [],
      facts: {},
    });
  });
});

describe('a lease', () => {
  it('is held until its time passes', () => {
    const soon = new Date(Date.now() + 60_000);
    expect(isHeld(soon)).toBe(true);
    expect(isHeld(new Date(Date.now() - 1))).toBe(false);
    expect(isHeld(null)).toBe(false);
    expect(isHeld(undefined)).toBe(false);
  });
});

it('gives every dimension a default weight, 100 together', () => {
  expect(Object.keys(DEFAULT_WEIGHTS)).toEqual([...DIMENSIONS]);
  expect(Object.values(DEFAULT_WEIGHTS).reduce((sum, weight) => sum + weight, 0)).toBe(100);
});

describe('the figures of some posts', () => {
  const post = (id: string, over: Parameters<typeof postItem>[0] | Record<string, unknown> = {}) => postItem({ external_id: id, kind: 'POST', ...over });

  it('come from the posts that publish them', () => {
    const items = [
      post('1', { media_type: 'REELS', published_at: daysAgo(1), likes: 100, comments: 10, views: 3000 }),
      post('2', { media_type: 'IMAGE', published_at: daysAgo(8), likes: 50, comments: 2 }),
      post('3', { media_type: 'image', published_at: daysAgo(15), likes: null, comments: null, views: 1000 }),
      post('4', { published_at: daysAgo(40) }),
    ];
    expect(postMetrics(items, { followers: 1000, posts_total: 400, now: NOW })).toEqual({
      followers: 1000,
      posts_total: 400,
      posts_30d: 3,
      posts_per_week: 0.72,
      days_since_last_post: 1,
      engagement_rate_pct: 8.1,
      avg_likes: 75,
      avg_comments: 6,
      avg_views: 2000,
      video_share_pct: 33,
      formats: 2,
    });
  });

  it('are unknown, not 0, when there are no posts', () => {
    expect(postMetrics([], { followers: null, posts_total: null, now: NOW })).toEqual({
      followers: null,
      posts_total: null,
      posts_30d: null,
      posts_per_week: null,
      days_since_last_post: null,
      engagement_rate_pct: null,
      avg_likes: null,
      avg_comments: null,
      avg_views: null,
      video_share_pct: null,
      formats: null,
    });
  });

  it('say nothing of formats or video when no post carries a type', () => {
    expect(postMetrics([post('1', { published_at: daysAgo(2), likes: 1, comments: 1 })], { followers: null, posts_total: null, now: NOW })).toMatchObject({ posts_30d: 1, video_share_pct: null, formats: null, engagement_rate_pct: null });
  });

  it.each([
    ['reels', true],
    ['VIDEO', true],
    ['Short', true],
    ['CAROUSEL_ALBUM', false],
    ['', false],
  ])('%s is video: %s', (type, video) => {
    expect(isVideo(type)).toBe(video);
  });
});

describe('a post', () => {
  it('has what it leaves out filled in, its words cut and its hashtags read off them', () => {
    const item = postItem({ external_id: '9', kind: 'POST', text: `Sunday #BoardGames ${'x'.repeat(2000)}` });
    expect(item).toMatchObject({ external_id: '9', kind: 'POST', title: '', url: '', media_type: '', published_at: null, likes: null, comments: null, views: null, hashtags: ['boardgames'] });
    expect(item.text).toHaveLength(1500);
    expect(postItem({ external_id: '9', kind: 'POST' }).text).toBe('');
  });

  it('keeps the hashtags it is given', () => {
    expect(postItem({ external_id: '9', kind: 'RESULT', text: '#one', hashtags: [] }).hashtags).toEqual([]);
  });
});

describe('a date a network sent', () => {
  it('is read from any form it comes in', () => {
    expect(dateOf('2026-11-27T10:00:00+0000')?.toISOString()).toBe('2026-11-27T10:00:00.000Z');
    expect(dateOf(NOW)).toEqual(NOW);
    expect(dateOf(0)?.getTime()).toBe(0);
  });

  it.each([null, undefined, '', 'next week'])('is none when it is %p', (raw) => {
    expect(dateOf(raw)).toBeNull();
  });
});
