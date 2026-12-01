import { chunks } from '@utils/chunks';
import { inSequence } from '@utils/in-sequence';
import { bearer, socialJson, withQuery } from '../../../social/providers/http';
import { YOUTUBE_ANALYTICS_SCOPE, YOUTUBE_SERVICE } from '../../../social/providers/youtube';
import { DAY_MS } from '../../campaign.types';
import type { InsightAccount, InsightDay, InsightPost, MetricGap, Needs, NetworkInsights, Reading, SocialMetric } from './insight.types';
import { allowed, blank, gapOf, lookTogether, metricsOf, missing, orGap, put, spanOf, whole } from './reading';

/**
 * YouTube's two APIs. The Data API counts views, likes and comments as they
 * stand; the Analytics API's `reports.query` knows how long people watched, what
 * they shared and whether they subscribed, two or three days late. Neither gives
 * a video's unique viewers, or the clicks on its description's links.
 */

const DATA_API = 'https://www.googleapis.com/youtube/v3/videos';
const ANALYTICS_API = 'https://youtubeanalytics.googleapis.com/v2/reports';
const ANALYTICS = [YOUTUBE_ANALYTICS_SCOPE];
/** The most ids one Data API call takes. */
const MAX_IDS = 50;

const POST: Needs = {
  views: [],
  engagement: [],
  likes: [],
  comments: [],
  shares: ANALYTICS,
  saves: ANALYTICS,
  follows: ANALYTICS,
  video_views: [],
  watch_time_s: ANALYTICS,
  avg_watch_s: ANALYTICS,
};
const POST_METRICS = metricsOf(POST);

const ACCOUNT: Needs = { views: ANALYTICS, engagement: ANALYTICS, follows: ANALYTICS };
const ACCOUNT_METRICS = metricsOf(ACCOUNT);

const COUNTS: Readonly<Record<string, readonly SocialMetric[]>> = { viewCount: ['views', 'video_views'], likeCount: ['likes'], commentCount: ['comments'] };
const REPORT: Readonly<Record<string, SocialMetric>> = {
  shares: 'shares',
  videosAddedToPlaylists: 'saves',
  subscribersGained: 'follows',
  estimatedMinutesWatched: 'watch_time_s',
  averageViewDuration: 'avg_watch_s',
};
const DAILY: Readonly<Record<string, SocialMetric>> = { views: 'views', likes: 'likes', comments: 'comments', shares: 'shares', subscribersGained: 'follows' };

interface Videos {
  items?: { id?: string; statistics?: Record<string, unknown> }[];
}

interface Report {
  columnHeaders?: { name?: string }[];
  rows?: unknown[][];
}

type Row = ReadonlyMap<string, unknown>;

const get = <T>(account: InsightAccount, url: string, params: Record<string, string>) =>
  socialJson<T>(YOUTUBE_SERVICE, withQuery(url, params), { headers: bearer(account.handle.access_token) });

/** Each video's counts as they stand, or why there are none. */
async function countsOf(account: InsightAccount, ids: readonly string[]): Promise<ReadonlyMap<string, Record<string, unknown>> | MetricGap> {
  try {
    const pages = await inSequence(chunks(ids, MAX_IDS), (part) => get<Videos>(account, DATA_API, { part: 'statistics', id: part.join(',') }));
    return new Map(pages.flatMap((page) => page.items ?? []).map((video): [string, Record<string, unknown>] => [video.id ?? '', video.statistics ?? {}]));
  } catch (error) {
    return gapOf(error);
  }
}

/** A report, each row by its columns' names. */
async function report(account: InsightAccount, params: Record<string, string>): Promise<Row[] | MetricGap> {
  if (!allowed(account.scopes, ANALYTICS)) return 'MISSING_PERMISSION';
  try {
    const { columnHeaders = [], rows = [] } = await get<Report>(account, ANALYTICS_API, { ids: 'channel==MINE', ...params });
    return rows.map((row) => new Map(columnHeaders.map((column, index): [string, unknown] => [column.name ?? '', row[index]])));
  } catch (error) {
    return gapOf(error);
  }
}

const dayOf = (at: number): string => new Date(at).toISOString().slice(0, 10);

/** What each video did since the oldest of them went out, a day early: YouTube's days are the Pacific's. */
function videosReport(account: InsightAccount, posts: readonly InsightPost[], now: Date): Promise<Row[] | MetricGap> {
  const oldest = Math.min(...posts.map((post) => post.published_at.getTime()));
  const ids = posts.map((post) => post.external_id);
  return report(account, {
    startDate: dayOf(oldest - DAY_MS),
    endDate: dayOf(now.getTime()),
    metrics: Object.keys(REPORT).join(','),
    filters: `video==${ids.join(',')}`,
    // Only several videos can be told apart in one report; one is the whole of it.
    ...(ids.length > 1 ? { dimensions: 'video' } : {}),
  });
}

function putCounts(reading: Reading, statistics: Record<string, unknown> | MetricGap): void {
  for (const [name, metrics] of Object.entries(COUNTS)) {
    const outcome = typeof statistics === 'object' ? orGap(statistics[name]) : statistics;
    for (const metric of metrics) put(reading, metric, outcome);
  }
}

function putReport(reading: Reading, row: Row | MetricGap): void {
  for (const [name, metric] of Object.entries(REPORT)) {
    const outcome = typeof row === 'object' ? orGap(row.get(name)) : row;
    // Watch time comes in minutes.
    put(reading, metric, metric === 'watch_time_s' && typeof outcome === 'number' ? outcome * 60 : outcome);
  }
}

const rowFor = (rows: readonly Row[] | MetricGap, id: string): Row | MetricGap =>
  typeof rows === 'string' ? rows : (rows.find((row) => (row.get('video') ?? id) === id) ?? 'NOT_YET');

async function readPosts(account: InsightAccount, posts: readonly InsightPost[], now: Date): Promise<Map<string, Reading>> {
  const [statistics, rows] = await Promise.all([countsOf(account, posts.map((post) => post.external_id)), videosReport(account, posts, now)]);
  return new Map(
    posts.map(({ external_id }): [string, Reading] => {
      const reading = blank();
      putCounts(reading, typeof statistics === 'string' ? statistics : (statistics.get(external_id) ?? 'POST_NOT_FOUND'));
      putReport(reading, rowFor(rows, external_id));
      return [external_id, whole(reading, POST_METRICS)];
    })
  );
}

function readingOfDay(rows: readonly Row[] | MetricGap, key: string): Reading {
  const row = typeof rows === 'string' ? rows : (rows.find((one) => one.get('day') === key) ?? 'NOT_YET');
  if (typeof row === 'string') return whole(missing(ACCOUNT_METRICS, row), ACCOUNT_METRICS);
  const reading = blank();
  for (const [name, metric] of Object.entries(DAILY)) put(reading, metric, orGap(row.get(name)));
  return whole(reading, ACCOUNT_METRICS);
}

async function readDays(account: InsightAccount, days: readonly InsightDay[]): Promise<Map<string, Reading>> {
  const { keys, first, last } = spanOf(days);
  const rows = await report(account, { startDate: first, endDate: last, metrics: Object.keys(DAILY).join(','), dimensions: 'day' });
  return new Map(keys.map((key): [string, Reading] => [key, readingOfDay(rows, key)]));
}

async function stillOnYoutube(account: InsightAccount, ids: readonly string[]): Promise<ReadonlySet<string>> {
  const { items = [] } = await get<Videos>(account, DATA_API, { part: 'id', id: ids.join(',') });
  return new Set(items.map((video) => video.id ?? ''));
}

export const youtubeInsights: NetworkInsights = {
  post: POST,
  account: ACCOUNT,
  readPostInsights: readPosts,
  readAccountInsights: readDays,
  lookUp: (account, posts) => lookTogether(posts, MAX_IDS, (ids) => stillOnYoutube(account, ids)),
};
