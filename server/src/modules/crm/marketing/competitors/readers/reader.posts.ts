import { average, engagementMetrics } from '../../socialIntel/socialIntel.engagement';
import { hashtagsOf } from '../../socialIntel/socialIntel.content';
import type { ReadItem, SourceMetrics } from '../competitor.types';

/**
 * The figures of a list of posts, worked out one way for every network: the
 * same arithmetic the Social Intelligence page uses, so a competitor and a lead
 * are never measured differently.
 */

/** An engagement rate this high is a person's to look at, not this module's; the flag is not used here. */
const NO_ANOMALY_PCT = 100;
const VIDEO_TYPES = new Set(['VIDEO', 'REELS', 'REEL', 'SHORT', 'VIDEOS']);
const TEXT_LIMIT = 1500;

export const isVideo = (type: string): boolean => VIDEO_TYPES.has(type.toUpperCase());

const known = (values: readonly (number | null)[]): number[] => values.filter((value): value is number => value !== null);

/** The figures of these posts; each is null when no post says anything about it. */
export function postMetrics(items: readonly ReadItem[], context: { followers: number | null; posts_total: number | null; now: Date }): Partial<SourceMetrics> {
  const engagement = engagementMetrics(
    items.map((item) => ({
      id: item.external_id,
      caption: '',
      media_type: item.media_type,
      media_product_type: '',
      permalink: item.url,
      timestamp: item.published_at?.toISOString() ?? null,
      like_count: item.likes,
      comments_count: item.comments,
    })),
    { now: context.now, followers: context.followers, media_count: context.posts_total, anomaly_rate_pct: NO_ANOMALY_PCT }
  );
  const types = new Set(items.map((item) => item.media_type.toUpperCase()).filter(Boolean));
  const typed = items.filter((item) => item.media_type);
  return {
    followers: context.followers,
    posts_total: context.posts_total,
    posts_30d: items.length > 0 ? engagement.posts_last_30_days : null,
    posts_per_week: engagement.posts_per_week,
    days_since_last_post: engagement.days_since_last_post,
    engagement_rate_pct: engagement.engagement_rate_pct,
    avg_likes: engagement.avg_likes,
    avg_comments: engagement.avg_comments,
    avg_views: average(known(items.map((item) => item.views))),
    video_share_pct: typed.length > 0 ? Math.round((typed.filter((item) => isVideo(item.media_type)).length / typed.length) * 100) : null,
    formats: types.size > 0 ? types.size : null,
  };
}

/** A post with what it leaves out filled in: no title unless it has one, and the hashtags read off its words. */
export function postItem(post: Pick<ReadItem, 'external_id' | 'kind'> & Partial<ReadItem>): ReadItem {
  const text = (post.text ?? '').slice(0, TEXT_LIMIT);
  return {
    title: '',
    url: '',
    media_type: '',
    published_at: null,
    likes: null,
    comments: null,
    views: null,
    hashtags: hashtagsOf(text),
    ...post,
    text,
  };
}

/** A date a network sent, or null when it is not one. */
export function dateOf(raw: string | number | Date | null | undefined): Date | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}
