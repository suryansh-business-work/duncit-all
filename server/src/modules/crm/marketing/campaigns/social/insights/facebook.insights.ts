import { graphGet, graphTime } from '../../../social/providers/meta';
import { isGraphId } from '../../../social/providers/meta.media';
import { DAY_MS } from '../../campaign.types';
import { askGraph, fill, kindOf, valueOf, withheld, type GraphAnswer, type GraphInsight } from './graph.insights';
import type { InsightAccount, InsightDay, InsightPost, MetricGap, Needs, NetworkInsights, Reading, SocialMetric } from './insight.types';
import { allowed, blank, inTurn, lookEach, metricsOf, missing, numberIn, orGap, postKey, put, spanOf, whole } from './reading';

/**
 * A Facebook Page's own insights: `GET /{post}/insights`, `GET /{video}/video_insights`
 * and `GET /{page}/insights`. Meta withdrew every impression metric by 2026; a
 * post's "media views" took their place.
 *
 * A video is published as a video, and its views and clicks are counted on the
 * post Facebook wraps round it, so that post is looked up first.
 */

const INSIGHTS = ['read_insights'];

const POST: Needs = {
  views: INSIGHTS,
  reach: INSIGHTS,
  engagement: [],
  likes: [],
  comments: [],
  shares: [],
  link_clicks: INSIGHTS,
  post_clicks: INSIGHTS,
  follows: INSIGHTS,
  video_views: INSIGHTS,
  watch_time_s: INSIGHTS,
  avg_watch_s: INSIGHTS,
};
const POST_METRICS = metricsOf(POST);

const ACCOUNT: Needs = {
  views: INSIGHTS,
  reach: INSIGHTS,
  engagement: INSIGHTS,
  profile_visits: INSIGHTS,
  link_clicks: INSIGHTS,
  follows: INSIGHTS,
};
const ACCOUNT_METRICS = metricsOf(ACCOUNT);

type Names = Readonly<Record<string, SocialMetric>>;

const COUNTED: readonly SocialMetric[] = ['engagement', 'likes', 'comments', 'shares'];
const POST_NAMES: Names = { post_media_view: 'views', post_total_media_view_unique: 'reach', post_clicks: 'post_clicks' };
const CLICKS_BY_TYPE = 'post_clicks_by_type';
const ON_POST: readonly SocialMetric[] = [...Object.values(POST_NAMES), 'link_clicks'];
const VIDEO_NAMES: Names = { blue_reels_play_count: 'video_views', post_video_followers: 'follows' };
const VIDEO_MS_NAMES: Names = { post_video_view_time: 'watch_time_s', post_video_avg_time_watched: 'avg_watch_s' };
const PAGE_NAMES: Names = {
  page_media_view: 'views',
  page_total_media_view_unique: 'reach',
  page_post_engagements: 'engagement',
  page_views_total: 'profile_visits',
  page_total_actions: 'link_clicks',
  page_daily_follows_unique: 'follows',
};

const SUMMED = 'summary(total_count).limit(0)';
const POST_FIELDS = `reactions.${SUMMED},comments.${SUMMED},shares`;
const VIDEO_FIELDS = `likes.${SUMMED},comments.${SUMMED}`;

interface Summary {
  summary?: { total_count?: number };
}

interface Counts {
  reactions?: Summary;
  likes?: Summary;
  comments?: Summary;
  shares?: { count?: number };
}

const get = <T>({ handle, creds }: InsightAccount, path: string, params: Record<string, string>) => graphGet<T>(creds.version, path, handle.access_token, params);

async function answersFor(account: InsightAccount, path: string, names: readonly string[], params: Record<string, string> = {}): Promise<GraphAnswer> {
  if (!allowed(account.scopes, INSIGHTS)) return withheld(names);
  return await askGraph(names, (metric) => get<{ data?: GraphInsight[] }>(account, path, { metric, ...params }));
}

interface PagePost {
  id?: string;
  attachments?: { data?: { target?: { id?: string } }[] };
}

/** The post Facebook made for each video, by the video's id; empty when the Page cannot be asked. */
async function postsOfVideos(account: InsightAccount): Promise<ReadonlyMap<string, string>> {
  try {
    const page = await get<{ data?: PagePost[] }>(account, `/${account.handle.external_id}/posts`, { fields: 'id,attachments{target{id}}', limit: '100' });
    return new Map((page.data ?? []).flatMap((post) => (post.attachments?.data ?? []).map((one): [string, string] => [one.target?.id ?? '', post.id ?? ''])));
  } catch {
    // Its post-level figures say NO_POST_ID; the video's own are still read.
    return new Map();
  }
}

const isVideo = (post: InsightPost): boolean => post.media_type === 'VIDEO' && !post.external_id.includes('_');

/** Likes, comments and shares, off a post. Nobody having shared it leaves the field out. */
async function countPost(account: InsightAccount, reading: Reading, postId: string): Promise<void> {
  const post = await get<Counts>(account, `/${postId}`, { fields: POST_FIELDS });
  put(reading, 'likes', orGap(post.reactions?.summary?.total_count));
  put(reading, 'comments', orGap(post.comments?.summary?.total_count));
  put(reading, 'shares', numberIn(post.shares?.count) ?? 0);
}

/** The same off a video whose post is not known: what is counted on the post cannot be read. */
async function countVideo(account: InsightAccount, reading: Reading, videoId: string): Promise<void> {
  const video = await get<Counts>(account, `/${videoId}`, { fields: VIDEO_FIELDS });
  put(reading, 'likes', orGap(video.likes?.summary?.total_count));
  put(reading, 'comments', orGap(video.comments?.summary?.total_count));
  for (const metric of [...ON_POST, 'shares' as const]) put(reading, metric, 'NO_POST_ID');
}

async function addPostInsights(account: InsightAccount, reading: Reading, postId: string): Promise<void> {
  const answers = await answersFor(account, `/${postId}/insights`, [...Object.keys(POST_NAMES), CLICKS_BY_TYPE]);
  fill(reading, answers, POST_NAMES);
  put(reading, 'link_clicks', kindOf(answers.get(CLICKS_BY_TYPE), 'link clicks'));
}

async function addVideoInsights(account: InsightAccount, reading: Reading, videoId: string): Promise<void> {
  const answers = await answersFor(account, `/${videoId}/video_insights`, [...Object.keys(VIDEO_NAMES), ...Object.keys(VIDEO_MS_NAMES)]);
  fill(reading, answers, VIDEO_NAMES);
  fill(reading, answers, VIDEO_MS_NAMES, true);
}

async function readPost(account: InsightAccount, post: InsightPost, postsByVideo: ReadonlyMap<string, string>): Promise<Reading> {
  if (!isGraphId(post.external_id)) return missing(POST_METRICS, 'NO_POST_ID');
  const video = isVideo(post);
  const postId = video ? postsByVideo.get(post.external_id) : post.external_id;
  const reading = blank();
  if (postId) {
    await countPost(account, reading, postId);
    await addPostInsights(account, reading, postId);
  } else {
    await countVideo(account, reading, post.external_id);
  }
  if (video) await addVideoInsights(account, reading, post.external_id);
  return whole(reading, video ? POST_METRICS : [...COUNTED, ...ON_POST]);
}

async function readPosts(account: InsightAccount, posts: readonly InsightPost[]): Promise<Map<string, Reading>> {
  const postsByVideo = posts.some(isVideo) ? await postsOfVideos(account) : new Map<string, string>();
  return inTurn(posts, postKey, POST_METRICS, (post) => readPost(account, post, postsByVideo));
}

/** A value of a Page's series belongs to the day before its end. */
function dayBefore(endTime: string | undefined): string {
  const end = endTime ? graphTime(endTime).getTime() : Number.NaN;
  return Number.isNaN(end) ? '' : new Date(end - DAY_MS).toISOString().slice(0, 10);
}

/**
 * One day out of a metric that comes by the day.
 * @returns that day's entry, or why there is none
 */
function onDay(answer: GraphInsight | MetricGap | undefined, key: string): GraphInsight | MetricGap | undefined {
  if (typeof answer !== 'object') return answer;
  const value = answer.values?.find((one) => dayBefore(one.end_time) === key);
  return value ? { values: [value] } : 'NOT_YET';
}

const nextDay = (key: string): string => new Date(Date.parse(`${key}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);

async function readDays(account: InsightAccount, days: readonly InsightDay[]): Promise<Map<string, Reading>> {
  const { keys, first, last } = spanOf(days);
  const window = { period: 'day', since: first, until: nextDay(last) };
  const answers = await answersFor(account, `/${account.handle.external_id}/insights`, Object.keys(PAGE_NAMES), window);
  return new Map(
    keys.map((key): [string, Reading] => {
      const reading = blank();
      for (const [name, metric] of Object.entries(PAGE_NAMES)) put(reading, metric, valueOf(onDay(answers.get(name), key)));
      return [key, whole(reading, ACCOUNT_METRICS)];
    })
  );
}

export const facebookInsights: NetworkInsights = {
  post: POST,
  account: ACCOUNT,
  readPostInsights: readPosts,
  readAccountInsights: readDays,
  lookUp: (account, posts) => lookEach(posts.filter((post) => isGraphId(post.external_id)), (id) => get(account, `/${id}`, { fields: 'id' })),
};
