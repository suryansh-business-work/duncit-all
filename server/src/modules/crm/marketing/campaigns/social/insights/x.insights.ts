import { bearer, socialJson, withQuery } from '../../../social/providers/http';
import { X_API, X_SERVICE } from '../../../social/providers/x';
import { DAY_MS } from '../../campaign.types';
import type { InsightAccount, InsightDay, InsightPost, MetricGap, Needs, NetworkInsights, Reading, SocialMetric } from './insight.types';
import { allowed, blank, gapOf, metricsOf, missing, numberIn, orGap, put, whole, type Outcome } from './reading';

/**
 * X's own figures: a post's public metrics, its private ones (link and profile
 * clicks, for its own author and for thirty days), and who followed because of it,
 * from `GET /2/tweets/analytics`. X gives no reach, and nothing for a whole profile.
 */

const OWN = ['tweet.read'];
const PRIVATE_MS = 30 * DAY_MS;
/** The most posts one call takes. */
const MAX_IDS = 100;

const POST: Needs = {
  views: [],
  engagement: [],
  likes: [],
  comments: [],
  shares: [],
  saves: [],
  link_clicks: OWN,
  profile_visits: OWN,
  follows: OWN,
};
const POST_METRICS = metricsOf(POST);

const PUBLIC: Readonly<Record<string, SocialMetric>> = { impression_count: 'views', like_count: 'likes', reply_count: 'comments', bookmark_count: 'saves' };
/** Passing a post on is one of two things there. */
const SHARES = ['retweet_count', 'quote_count'];
const PRIVATE: Readonly<Record<string, SocialMetric>> = { url_link_clicks: 'link_clicks', user_profile_clicks: 'profile_visits' };

type Counts = Record<string, unknown>;

interface Post {
  id?: string;
  public_metrics?: Counts;
  non_public_metrics?: Counts;
}

interface Analytics {
  id?: string;
  follows?: number;
  timestamped_metrics?: { metrics?: { follows?: number } }[];
}

const get = <T>(account: InsightAccount, path: string, params: Record<string, string>) =>
  socialJson<T>(X_SERVICE, withQuery(`${X_API}${path}`, params), { headers: bearer(account.handle.access_token) });

const isPost = (post: InsightPost): boolean => /^\d{1,19}$/.test(post.external_id);

/** The posts X still has, by id. */
async function lookUp(account: InsightAccount, posts: readonly InsightPost[], fields: string): Promise<Map<string, Post>> {
  const found = new Map<string, Post>();
  for (let from = 0; from < posts.length; from += MAX_IDS) {
    const ids = posts.slice(from, from + MAX_IDS).map((post) => post.external_id);
    const answer = await get<{ data?: Post[] }>(account, '/tweets', { ids: ids.join(','), 'tweet.fields': fields });
    for (const post of answer.data ?? []) found.set(post.id ?? '', post);
  }
  return found;
}

function readingOf(post: Post | undefined, hidden: MetricGap | null): Reading {
  if (!post) return missing(POST_METRICS, 'POST_NOT_FOUND');
  const reading = blank();
  const counts = post.public_metrics ?? {};
  for (const [name, metric] of Object.entries(PUBLIC)) put(reading, metric, orGap(counts[name]));
  const passedOn = SHARES.flatMap((name) => numberIn(counts[name]) ?? []);
  put(reading, 'shares', passedOn.length > 0 ? passedOn.reduce((sum, count) => sum + count, 0) : 'NOT_YET');
  for (const [name, metric] of Object.entries(PRIVATE)) put(reading, metric, hidden ?? orGap(post.non_public_metrics?.[name]));
  return reading;
}

type Readings = [string, Reading][];

async function readPublic(account: InsightAccount, posts: readonly InsightPost[], hidden: MetricGap): Promise<Readings> {
  try {
    const found = await lookUp(account, posts, 'public_metrics');
    return posts.map(({ external_id }) => [external_id, readingOf(found.get(external_id), hidden)]);
  } catch (error) {
    return posts.map(({ external_id }) => [external_id, missing(POST_METRICS, gapOf(error))]);
  }
}

/** Posts young enough for their private figures. Being refused those is not being refused the public ones. */
async function readRecent(account: InsightAccount, posts: readonly InsightPost[]): Promise<Readings> {
  if (!allowed(account.scopes, OWN)) return readPublic(account, posts, 'MISSING_PERMISSION');
  try {
    const found = await lookUp(account, posts, 'public_metrics,non_public_metrics');
    return posts.map(({ external_id }) => [external_id, readingOf(found.get(external_id), null)]);
  } catch (error) {
    const gap = gapOf(error);
    if (gap !== 'RECONNECT' && gap !== 'RATE_LIMITED') return readPublic(account, posts, gap);
    return posts.map(({ external_id }) => [external_id, missing(POST_METRICS, gap)]);
  }
}

/** Who followed because of each post, since the oldest of them. */
async function followsOf(account: InsightAccount, posts: readonly InsightPost[], now: Date): Promise<(id: string) => Outcome> {
  const start = new Date(Math.min(...posts.map((post) => post.published_at.getTime())));
  const found = new Map<string, Outcome>();
  try {
    for (let from = 0; from < posts.length; from += MAX_IDS) {
      const answer = await get<{ data?: Analytics[] }>(account, '/tweets/analytics', {
        ids: posts.slice(from, from + MAX_IDS).map((post) => post.external_id).join(','),
        start_time: start.toISOString(),
        end_time: now.toISOString(),
        granularity: 'total',
        'analytics.fields': 'id,follows,timestamped_metrics',
      });
      for (const row of answer.data ?? []) found.set(row.id ?? '', orGap(row.follows ?? row.timestamped_metrics?.[0]?.metrics?.follows));
    }
  } catch (error) {
    const gap = gapOf(error);
    return () => gap;
  }
  return (id) => found.get(id) ?? 'NOT_YET';
}

/** The follows of every post that could be read at all. */
async function addFollows(account: InsightAccount, readings: ReadonlyMap<string, Reading>, posts: readonly InsightPost[], now: Date): Promise<void> {
  const open = [...readings].filter(([, reading]) => !reading.gaps.follows);
  if (open.length === 0) return;
  const ids = new Set(open.map(([id]) => id));
  const follows = await followsOf(account, posts.filter((post) => ids.has(post.external_id)), now);
  for (const [id, reading] of open) put(reading, 'follows', follows(id));
}

async function readPosts(account: InsightAccount, posts: readonly InsightPost[], now: Date): Promise<Map<string, Reading>> {
  const known = posts.filter(isPost);
  const isRecent = (post: InsightPost): boolean => now.getTime() - post.published_at.getTime() < PRIVATE_MS;
  const recent = known.filter(isRecent);
  const older = known.filter((post) => !isRecent(post));
  const readings = new Map<string, Reading>(posts.map((post) => [post.external_id, missing(POST_METRICS, 'NO_POST_ID')]));
  if (recent.length > 0) for (const [id, reading] of await readRecent(account, recent)) readings.set(id, reading);
  if (older.length > 0) for (const [id, reading] of await readPublic(account, older, 'TOO_OLD')) readings.set(id, reading);
  await addFollows(account, readings, known, now);
  for (const reading of readings.values()) whole(reading, POST_METRICS);
  return readings;
}

/** Nothing: X gives no figures for a profile beyond how many follow it. */
const readDays = (_account: InsightAccount, days: readonly InsightDay[]): Promise<Map<string, Reading>> =>
  Promise.resolve(new Map(days.map((day): [string, Reading] => [day.key, whole(blank(), [])])));

export const xInsights: NetworkInsights = { post: POST, account: {}, readPostInsights: readPosts, readAccountInsights: readDays };
