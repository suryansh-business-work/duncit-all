import { average, engagementMetrics, median } from '../../socialIntel.engagement';
import type { IntelMedia } from '../../socialIntel.types';

/**
 * Engagement is measured over the posts whose counts Meta sent. Hidden likes
 * are left out (never counted as zero), every figure is null when nothing
 * backs it, and anomalies are reasons to look — not verdicts.
 */

const NOW = new Date('2026-11-29T00:00:00Z');
const DAY = 86_400_000;

const post = (daysAgo: number, likes: number | null, comments: number | null, id = `m${daysAgo}`): IntelMedia => ({
  id,
  caption: '',
  media_type: 'IMAGE',
  media_product_type: 'FEED',
  permalink: `https://www.instagram.com/p/${id}/`,
  timestamp: new Date(NOW.getTime() - daysAgo * DAY).toISOString(),
  like_count: likes,
  comments_count: comments,
});

const options = { now: NOW, followers: 1000, media_count: 500, anomaly_rate_pct: 20 };

describe('average and median', () => {
  it('are null for no values and round to two decimals', () => {
    expect(average([])).toBeNull();
    expect(median([])).toBeNull();
    expect(average([1, 2, 2])).toBe(1.67);
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});

describe('engagementMetrics', () => {
  it('measures likes, comments and the rate over the posts that have counts', () => {
    const m = engagementMetrics([post(1, 40, 4), post(8, 60, 6), post(15, 50, 5)], options);
    expect(m).toMatchObject({ sample_size: 3, with_likes: 3, avg_likes: 50, avg_comments: 5, median_likes: 50, engagement_rate_pct: 5.5, days_since_last_post: 1, posts_last_30_days: 3, posts_last_90_days: 3 });
    expect(m.anomalies).toEqual([]);
  });

  it('leaves hidden likes out instead of counting them as zero, and has no rate without them', () => {
    const m = engagementMetrics([post(1, null, 3), post(2, null, 5), post(3, 30, 4)], options);
    expect(m.avg_likes).toBe(30);
    expect(m.with_likes).toBe(1);
    expect(m.anomalies).toContain('LIKES_HIDDEN');
    const allHidden = engagementMetrics([post(1, null, 3)], options);
    expect(allHidden).toMatchObject({ avg_likes: null, median_likes: null, engagement_rate_pct: null });
  });

  it('has no rate when followers are unknown or zero', () => {
    expect(engagementMetrics([post(1, 10, 1)], { ...options, followers: null }).engagement_rate_pct).toBeNull();
    expect(engagementMetrics([post(1, 10, 1)], { ...options, followers: 0 }).engagement_rate_pct).toBeNull();
  });

  it('is empty-safe: no posts gives nulls, zero counts and an unknown rhythm', () => {
    expect(engagementMetrics([], options)).toMatchObject({ sample_size: 0, avg_likes: null, days_since_last_post: null, posts_per_week: null, consistency: 'UNKNOWN', covers_90_days: false, anomalies: [] });
  });

  it('knows when the sample covers 90 days, so a low count is a fact', () => {
    const sparse = engagementMetrics([post(10, 5, 1), post(120, 5, 1)], options);
    expect(sparse).toMatchObject({ covers_90_days: true, posts_last_90_days: 1, consistency: 'SPARSE' });
    const short = engagementMetrics([post(1, 5, 1), post(2, 5, 1)], options);
    expect(short.covers_90_days).toBe(false);
    const everything = engagementMetrics([post(1, 5, 1), post(2, 5, 1)], { ...options, media_count: 2 });
    expect(everything.covers_90_days).toBe(true);
  });

  it('calls evenly spaced posts regular and bursts irregular', () => {
    const weekly = engagementMetrics([0, 7, 14, 21, 28].map((d) => post(d, 10, 1)), options);
    expect(weekly.consistency).toBe('REGULAR');
    expect(weekly.posts_per_week).toBe(1.25);
    const bursty = engagementMetrics([0, 1, 2, 60, 61, 89].map((d) => post(d, 10, 1)), options);
    expect(bursty.consistency).toBe('IRREGULAR');
  });

  it('flags a very high rate, comment-heavy posts and a like spike for a person to look at', () => {
    const high = engagementMetrics([post(1, 300, 10)], { ...options, followers: 1000 });
    expect(high.anomalies).toContain('HIGH_RATE');
    const chatty = engagementMetrics([post(1, 10, 9), post(2, 12, 8)], options);
    expect(chatty.anomalies).toContain('COMMENT_HEAVY');
    const spike = engagementMetrics([post(1, 10, 1), post(2, 12, 1), post(3, 9, 1), post(4, 11, 1), post(5, 900, 1)], { ...options, followers: 100_000 });
    expect(spike.anomalies).toEqual(['LIKE_SPIKE']);
  });
});
