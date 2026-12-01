import { isGraphId } from '../../../social/providers/meta.media';
import { threadsGet } from '../../../social/providers/threads';
import { askGraph, fill, together, withheld, type GraphAnswer, type GraphInsight } from './graph.insights';
import type { InsightAccount, InsightDay, InsightPost, Needs, NetworkInsights, Reading, SocialMetric } from './insight.types';
import { allowed, blank, inTurn, lookEach, metricsOf, missing, postKey, put } from './reading';

/**
 * Threads' own insights: `GET /{post}/insights` and `GET /{profile}/threads_insights`.
 * Link clicks are counted for the whole profile, never per post.
 */

const INSIGHTS = ['threads_manage_insights'];

const POST: Needs = { views: INSIGHTS, engagement: INSIGHTS, likes: INSIGHTS, comments: INSIGHTS, shares: INSIGHTS };
const POST_METRICS = metricsOf(POST);

const ACCOUNT: Needs = { engagement: INSIGHTS, profile_visits: INSIGHTS, link_clicks: INSIGHTS };
const ACCOUNT_METRICS = metricsOf(ACCOUNT);

const POST_NAMES: Readonly<Record<string, SocialMetric>> = { views: 'views', likes: 'likes', replies: 'comments' };
/** Passing a post on is one of three things there. */
const SHARES = ['reposts', 'quotes', 'shares'];
const ACTIONS = ['likes', 'replies', 'reposts', 'quotes'];

interface Page {
  data?: GraphInsight[];
}

async function answersFor(account: InsightAccount, path: string, names: readonly string[], params: Record<string, string> = {}): Promise<GraphAnswer> {
  if (!allowed(account.scopes, INSIGHTS)) return withheld(names);
  return await askGraph(names, (metric) => threadsGet<Page>(account.creds.version, path, account.handle.access_token, { metric, ...params }));
}

async function readPost(account: InsightAccount, post: InsightPost): Promise<Reading> {
  if (!isGraphId(post.external_id)) return missing(POST_METRICS, 'NO_POST_ID');
  const answers = await answersFor(account, `/${post.external_id}/insights`, [...Object.keys(POST_NAMES), ...SHARES]);
  const reading = blank();
  fill(reading, answers, POST_NAMES);
  put(reading, 'shares', together(answers, SHARES));
  return reading;
}

async function readDay(account: InsightAccount, day: InsightDay): Promise<Reading> {
  const window = { since: String(Math.floor(day.start.getTime() / 1000)), until: String(Math.floor(day.end.getTime() / 1000)) };
  const answers = await answersFor(account, `/${account.handle.external_id}/threads_insights`, ['views', ...ACTIONS, 'clicks'], window);
  const reading = blank();
  // A profile's "views" are people opening the profile, not its posts.
  put(reading, 'profile_visits', together(answers, ['views']));
  put(reading, 'engagement', together(answers, ACTIONS));
  put(reading, 'link_clicks', together(answers, ['clicks']));
  return reading;
}

export const threadsInsights: NetworkInsights = {
  post: POST,
  account: ACCOUNT,
  readPostInsights: (account, posts) => inTurn(posts, postKey, POST_METRICS, (post) => readPost(account, post)),
  readAccountInsights: (account, days) => inTurn(days, (day) => day.key, ACCOUNT_METRICS, (day) => readDay(account, day)),
  lookUp: (account, posts) =>
    lookEach(posts.filter((post) => isGraphId(post.external_id)), (id) => threadsGet(account.creds.version, `/${id}`, account.handle.access_token, { fields: 'id' })),
};
