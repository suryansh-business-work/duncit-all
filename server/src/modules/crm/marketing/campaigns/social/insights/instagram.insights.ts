import { graphBase } from '../../../social/providers/instagram';
import { graphGet } from '../../../social/providers/meta';
import { isGraphId } from '../../../social/providers/meta.media';
import { DAY_MS } from '../../campaign.types';
import { askGraph, fill, withheld, type GraphAnswer, type GraphInsight } from './graph.insights';
import type { InsightAccount, InsightDay, InsightPost, Needs, NetworkInsights, Reading, SocialMetric } from './insight.types';
import { allowed, blank, inTurn, lookEach, metricsOf, missing, orGap, postKey, put, whole } from './reading';

/**
 * Instagram's own insights: `GET /{media}/insights` and `GET /{account}/insights`.
 * A caption's links cannot be tapped, so only a story counts link taps, and a
 * story's figures are gone a day after it is.
 */

/** The same permission, as Facebook Login and the retired Instagram Login call it. */
const INSIGHTS = ['instagram_manage_insights', 'instagram_business_manage_insights'];

const POST: Needs = {
  views: INSIGHTS,
  reach: INSIGHTS,
  engagement: [],
  likes: [],
  comments: [],
  shares: INSIGHTS,
  saves: INSIGHTS,
  link_clicks: INSIGHTS,
  profile_visits: INSIGHTS,
  follows: INSIGHTS,
  video_views: INSIGHTS,
  watch_time_s: INSIGHTS,
  avg_watch_s: INSIGHTS,
};
const POST_METRICS = metricsOf(POST);

const ACCOUNT: Needs = { views: INSIGHTS, reach: INSIGHTS, engagement: INSIGHTS, link_clicks: INSIGHTS };
const ACCOUNT_METRICS = metricsOf(ACCOUNT);

type Names = Readonly<Record<string, SocialMetric>>;

const SEEN: Names = { views: 'views', reach: 'reach', shares: 'shares', total_interactions: 'engagement' };
const LIKED: Names = { likes: 'likes', comments: 'comments', saved: 'saves' };
const VISITED: Names = { profile_visits: 'profile_visits', follows: 'follows' };

/** How one kind of media is counted: its counts, its watch times in milliseconds, and what its plays are called. */
interface Product {
  counts: Names;
  watch: Names;
  plays: Names;
}

const PRODUCTS: Readonly<Record<string, Product>> = {
  FEED: { counts: { ...SEEN, ...LIKED, ...VISITED }, watch: {}, plays: {} },
  // A single feed video goes out as one of these too.
  REELS: {
    counts: { ...SEEN, ...LIKED },
    watch: { ig_reels_avg_watch_time: 'avg_watch_s', ig_reels_video_view_total_time: 'watch_time_s' },
    plays: { views: 'video_views' },
  },
  STORY: { counts: { ...SEEN, ...VISITED, replies: 'comments', link_clicks: 'link_clicks' }, watch: {}, plays: {} },
};

const ACCOUNT_NAMES: Names = { views: 'views', reach: 'reach', total_interactions: 'engagement', profile_links_taps: 'link_clicks' };

interface Media {
  media_product_type?: string;
  like_count?: number;
  comments_count?: number;
}

const get = <T>({ handle, creds }: InsightAccount, path: string, params: Record<string, string>) =>
  graphGet<T>(creds.version, path, handle.access_token, params, graphBase(handle));

const insights = (account: InsightAccount, id: string, params: Record<string, string>) => get<{ data?: GraphInsight[] }>(account, `/${id}/insights`, params);

async function answersFor(account: InsightAccount, post: InsightPost, names: readonly string[]): Promise<GraphAnswer> {
  if (!allowed(account.scopes, INSIGHTS)) return withheld(names);
  return await askGraph(names, (metric) => insights(account, post.external_id, { metric }));
}

async function readMedia(account: InsightAccount, post: InsightPost): Promise<Reading> {
  const media = await get<Media>(account, `/${post.external_id}`, { fields: 'media_product_type,like_count,comments_count' });
  const { counts, watch, plays } = PRODUCTS[media.media_product_type ?? ''] ?? PRODUCTS.FEED;
  const reading = blank();
  // The media's own counts are current; its insights are up to two days behind.
  if (counts.likes) put(reading, 'likes', orGap(media.like_count));
  if (counts.comments) put(reading, 'comments', orGap(media.comments_count));
  const answers = await answersFor(account, post, [...Object.keys(counts), ...Object.keys(watch)]);
  fill(reading, answers, counts);
  fill(reading, answers, watch, true);
  fill(reading, answers, plays);
  return whole(reading, [counts, watch, plays].flatMap((names) => Object.values(names)));
}

async function readPost(account: InsightAccount, post: InsightPost, now: Date): Promise<Reading> {
  if (!isGraphId(post.external_id)) return missing(POST_METRICS, 'NO_POST_ID');
  const gone = post.post_type === 'STORY' && now.getTime() - post.published_at.getTime() > DAY_MS;
  return gone ? missing(POST_METRICS, 'TOO_OLD') : await readMedia(account, post);
}

const seconds = (at: Date): number => Math.floor(at.getTime() / 1000);

async function readDay(account: InsightAccount, day: InsightDay): Promise<Reading> {
  if (!allowed(account.scopes, INSIGHTS)) return missing(ACCOUNT_METRICS, 'MISSING_PERMISSION');
  // Both ends are inside the window Instagram counts.
  const window = { metric_type: 'total_value', period: 'day', since: String(seconds(day.start)), until: String(seconds(day.end) - 1) };
  const answers = await askGraph(Object.keys(ACCOUNT_NAMES), (metric) => insights(account, account.handle.external_id, { metric, ...window }));
  const reading = blank();
  fill(reading, answers, ACCOUNT_NAMES);
  return reading;
}

export const instagramInsights: NetworkInsights = {
  post: POST,
  account: ACCOUNT,
  readPostInsights: (account, posts, now) => inTurn(posts, postKey, POST_METRICS, (post) => readPost(account, post, now)),
  readAccountInsights: (account, days) => inTurn(days, (day) => day.key, ACCOUNT_METRICS, (day) => readDay(account, day)),
  lookUp: (account, posts) => lookEach(posts.filter((post) => isGraphId(post.external_id)), (id) => get(account, `/${id}`, { fields: 'id' })),
};
