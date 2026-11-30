import { socialJson } from '../../../social/providers/http';
import { LINKEDIN_ANALYTICS_SCOPES, LINKEDIN_API, LINKEDIN_SERVICE, linkedinHeaders, orgUrn, shareStatistics, type ShareCounts } from '../../../social/providers/linkedin';
import { DAY_MS } from '../../campaign.types';
import type { InsightAccount, InsightDay, InsightPost, MetricGap, Needs, NetworkInsights, Reading, SocialMetric } from './insight.types';
import { allowed, blank, gapOf, metricsOf, missing, numberIn, orGap, put, whole, type Outcome } from './reading';

/**
 * A LinkedIn Page's own analytics: `organizationalEntityShareStatistics` for its
 * posts and its days, `organizationPageStatistics` for who opened the Page, and
 * `organizationalEntityFollowerStatistics` for who followed it. Organic only, and
 * kept for twelve months. A click there is any click on the post, its links
 * among them.
 */

const ANALYTICS = LINKEDIN_ANALYTICS_SCOPES;
const KEPT_MS = 365 * DAY_MS;
/** One call names every post in its address. */
const MAX_POSTS = 50;

const POST: Needs = {
  views: ANALYTICS,
  reach: ANALYTICS,
  engagement: ANALYTICS,
  likes: ANALYTICS,
  comments: ANALYTICS,
  shares: ANALYTICS,
  post_clicks: ANALYTICS,
};
const POST_METRICS = metricsOf(POST);

const ACCOUNT: Needs = { views: ANALYTICS, reach: ANALYTICS, engagement: ANALYTICS, profile_visits: ANALYTICS, follows: ANALYTICS };
const ACCOUNT_METRICS = metricsOf(ACCOUNT);

const COUNTS: Readonly<Record<keyof ShareCounts, SocialMetric>> = {
  impressionCount: 'views',
  uniqueImpressionsCount: 'reach',
  likeCount: 'likes',
  commentCount: 'comments',
  shareCount: 'shares',
  clickCount: 'post_clicks',
};

const isPost = (id: string): boolean => /^urn:li:(?:share|ugcPost):\d+$/.test(id);

/** A post nobody has seen yet is left out of LinkedIn's answer, and every count of it is zero. */
const UNSEEN: ShareCounts = { impressionCount: 0, uniqueImpressionsCount: 0, likeCount: 0, commentCount: 0, shareCount: 0, clickCount: 0 };

function readingOf(counts: ShareCounts | MetricGap): Reading {
  if (typeof counts === 'string') return missing(POST_METRICS, counts);
  const reading = blank();
  for (const [name, metric] of Object.entries(COUNTS)) {
    const outcome = orGap(counts[name as keyof ShareCounts]);
    // Unliking what was liked through an ad takes a like away that was never counted.
    put(reading, metric, typeof outcome === 'number' ? Math.max(0, outcome) : outcome);
  }
  return reading;
}

async function statisticsOf(account: InsightAccount, ids: readonly string[]): Promise<ReadonlyMap<string, ShareCounts> | MetricGap> {
  if (!allowed(account.scopes, ANALYTICS)) return 'MISSING_PERMISSION';
  const found = new Map<string, ShareCounts>();
  try {
    for (let from = 0; from < ids.length; from += MAX_POSTS) {
      const part = await shareStatistics(account.handle, ids.slice(from, from + MAX_POSTS), account.creds.version);
      for (const [id, counts] of part) found.set(id, counts);
    }
  } catch (error) {
    return gapOf(error);
  }
  return found;
}

async function readPosts(account: InsightAccount, posts: readonly InsightPost[], now: Date): Promise<Map<string, Reading>> {
  const kept = (post: InsightPost): boolean => now.getTime() - post.published_at.getTime() <= KEPT_MS;
  const ids = posts.filter((post) => isPost(post.external_id) && kept(post)).map((post) => post.external_id);
  const found = ids.length > 0 ? await statisticsOf(account, ids) : new Map<string, ShareCounts>();
  const countsOf = (post: InsightPost): ShareCounts | MetricGap => {
    if (!isPost(post.external_id)) return 'NO_POST_ID';
    if (!kept(post)) return 'TOO_OLD';
    return typeof found === 'string' ? found : (found.get(post.external_id) ?? UNSEEN);
  };
  return new Map(posts.map((post): [string, Reading] => [post.external_id, whole(readingOf(countsOf(post)), POST_METRICS)]));
}

interface DayRow {
  timeRange?: { start?: number };
  totalShareStatistics?: ShareCounts;
  totalPageStatistics?: { views?: { allPageViews?: { pageViews?: number } } };
  followerGains?: { organicFollowerGain?: number; paidFollowerGain?: number };
}

/** LinkedIn's days are UTC's. */
const startOf = (key: string): number => Date.parse(`${key}T00:00:00Z`);

/** One of the three analytics, by day. */
async function daily(account: InsightAccount, finder: string, keys: readonly string[]): Promise<readonly DayRow[] | MetricGap> {
  const range = `(timeRange:(start:${startOf(keys[0])},end:${startOf(keys[keys.length - 1]) + DAY_MS}),timeGranularityType:DAY)`;
  const page = encodeURIComponent(orgUrn(account.handle.external_id));
  try {
    const answer = await socialJson<{ elements?: DayRow[] }>(LINKEDIN_SERVICE, `${LINKEDIN_API}/${finder}=${page}&timeIntervals=${range}`, {
      headers: linkedinHeaders(account.handle.access_token, account.creds.version),
    });
    return [...(answer.elements ?? [])];
  } catch (error) {
    return gapOf(error);
  }
}

const FINDERS = {
  posts: 'organizationalEntityShareStatistics?q=organizationalEntity&organizationalEntity',
  page: 'organizationPageStatistics?q=organization&organization',
  followers: 'organizationalEntityFollowerStatistics?q=organizationalEntity&organizationalEntity',
} as const;

const onDay = (rows: readonly DayRow[] | MetricGap, key: string): DayRow | MetricGap =>
  typeof rows === 'string' ? rows : (rows.find((row) => row.timeRange?.start === startOf(key)) ?? 'NOT_YET');

function gained(row: DayRow | MetricGap): Outcome {
  if (typeof row === 'string') return row;
  const { organicFollowerGain, paidFollowerGain } = row.followerGains ?? {};
  return organicFollowerGain === undefined ? 'NOT_YET' : organicFollowerGain + (numberIn(paidFollowerGain) ?? 0);
}

async function readDays(account: InsightAccount, days: readonly InsightDay[]): Promise<Map<string, Reading>> {
  const keys = days.map((day) => day.key).sort((a, b) => a.localeCompare(b));
  if (!allowed(account.scopes, ANALYTICS)) {
    return new Map(keys.map((key): [string, Reading] => [key, whole(missing(ACCOUNT_METRICS, 'MISSING_PERMISSION'), ACCOUNT_METRICS)]));
  }
  const [posts, page, followers] = await Promise.all([
    daily(account, FINDERS.posts, keys),
    daily(account, FINDERS.page, keys),
    daily(account, FINDERS.followers, keys),
  ]);
  return new Map(
    keys.map((key): [string, Reading] => {
      const shares = onDay(posts, key);
      const visits = onDay(page, key);
      const reading = readingOf(typeof shares === 'string' ? shares : (shares.totalShareStatistics ?? 'NOT_YET'));
      put(reading, 'profile_visits', typeof visits === 'string' ? visits : orGap(visits.totalPageStatistics?.views?.allPageViews?.pageViews));
      put(reading, 'follows', gained(onDay(followers, key)));
      return [key, whole(reading, ACCOUNT_METRICS)];
    })
  );
}

export const linkedinInsights: NetworkInsights = { post: POST, account: ACCOUNT, readPostInsights: readPosts, readAccountInsights: readDays };
