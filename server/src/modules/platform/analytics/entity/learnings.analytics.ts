import { TUTORIAL_LANGUAGES } from '@modules/support/tutorial/tutorial.model';
import { countOf, splitPeriod, sumBy, type CountRow } from './aggregates';
import { consoleLink } from './links';
import type { AnalyticsWindow } from './window';
import {
  breakdown,
  fixedSlices,
  kpi,
  linkEverything,
  pct,
  tally,
  topSlices,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import {
  countViewers,
  loadEngagement,
  loadLinkClicks,
  loadVideos,
  type ActivityRow,
  type Engagement,
  type EngagementRow,
  type LearningVideo,
} from './learnings.data';

/**
 * Analytics > Learnings: whether the how-to videos Support publishes are
 * watched, finished, kept and passed on, and which ones members find helpful.
 */

const PAGE = consoleLink('support', '/learnings/insights');
const VIDEOS = consoleLink('support', '/learnings');

const COMPLETION_KEYS = ['COMPLETED', 'NOT_COMPLETED'] as const;
const RATING_KEYS = ['HELPFUL', 'NOT_HELPFUL'] as const;
const PERCENT = { format: 'PERCENT' } as const;

type VideoRow = EngagementRow | ActivityRow;

const valueOf = (row: EngagementRow) => row.value;
const idOf = (row: VideoRow) => row._id.tutorial.toHexString();
const isPublished = (video: LearningVideo) => video.status === 'PUBLISHED';

/** Every engagement kind as this period's line plus both periods' totals. */
function metricsOf(rows: Engagement, clicks: readonly CountRow[], window: AnalyticsWindow) {
  return {
    views: splitPeriod(rows.views, window, valueOf),
    completed: splitPeriod(rows.views, window, (row) => row.completed),
    plays: splitPeriod(rows.activity, window, (row) => row.plays),
    shares: splitPeriod(rows.activity, window, (row) => row.shares),
    downloads: splitPeriod(rows.activity, window, (row) => row.downloads),
    likes: splitPeriod(rows.likes, window, valueOf),
    saves: splitPeriod(rows.saves, window, valueOf),
    comments: splitPeriod(rows.comments, window, valueOf),
    rated: splitPeriod(rows.ratings, window, valueOf),
    helpful: splitPeriod(rows.ratings, window, (row) => row.helpful),
    clicks: splitPeriod(clicks, window, countOf),
  };
}

type Metrics = ReturnType<typeof metricsOf>;

/** Never above 100%: a member can finish a video they started before the period. */
const completionRate = (completed: number, plays: number) => Math.min(100, pct(completed, plays));

function learningKpis(m: Metrics, viewers: readonly [number, number], published: number): AnalyticsKpi[] {
  const finished = completionRate(m.completed.now, m.plays.now);
  const finishedBefore = completionRate(m.completed.before, m.plays.before);
  const helpful = pct(m.helpful.now, m.rated.now);
  const helpfulBefore = pct(m.helpful.before, m.rated.before);
  return [
    kpi('lrn_views', m.views.now, m.views.before),
    kpi('lrn_viewers', viewers[0], viewers[1]),
    kpi('lrn_plays', m.plays.now, m.plays.before),
    kpi('lrn_completion_rate', finished, finishedBefore, PERCENT),
    kpi('lrn_likes', m.likes.now, m.likes.before),
    kpi('lrn_saves', m.saves.now, m.saves.before),
    kpi('lrn_comments', m.comments.now, m.comments.before),
    kpi('lrn_shares', m.shares.now, m.shares.before),
    kpi('lrn_downloads', m.downloads.now, m.downloads.before),
    kpi('lrn_helpful_rate', helpful, helpfulBefore, PERCENT),
    kpi('lrn_link_clicks', m.clicks.now, m.clicks.before),
    kpi('lrn_published', published, null, { link: VIDEOS }),
  ];
}

function learningTrends(m: Metrics, window: AnalyticsWindow): AnalyticsTrend[] {
  return [
    trend('lrn_watching', window, [
      { key: 'lrn_plays', values: m.plays.series },
      { key: 'lrn_views', values: m.views.series },
      { key: 'lrn_completed', values: m.completed.series },
    ]),
    trend('lrn_engagement', window, [
      { key: 'lrn_likes', values: m.likes.series },
      { key: 'lrn_saves', values: m.saves.series },
      { key: 'lrn_comments', values: m.comments.series },
    ]),
    trend('lrn_reach', window, [
      { key: 'lrn_shares', values: m.shares.series },
      { key: 'lrn_downloads', values: m.downloads.series },
      { key: 'lrn_link_clicks', values: m.clicks.series },
    ]),
  ];
}

/** This period's rows of one kind, summed per video. */
const perVideo = <T extends VideoRow>(rows: readonly T[], amountOf: (row: T) => number) =>
  sumBy(rows.filter((row) => row._id.current), idOf, amountOf);

function learningBreakdowns(
  m: Metrics,
  views: ReadonlyMap<string, number>,
  videos: readonly LearningVideo[]
): AnalyticsBreakdown[] {
  const watched = videos.flatMap(({ id, topic, language }) => {
    const count = views.get(id);
    return count ? [{ topic, language, count }] : [];
  });
  const topics = new Map(videos.map((video) => [video.topic, video.topic_label]));
  const completion = new Map([
    ['COMPLETED', m.completed.now],
    ['NOT_COMPLETED', m.views.now - m.completed.now],
  ]);
  const ratings = new Map([
    ['HELPFUL', m.helpful.now],
    ['NOT_HELPFUL', m.rated.now - m.helpful.now],
  ]);
  const published = tally(videos.filter(isPublished).map((video) => video.topic));
  return [
    breakdown('lrn_views_by_topic', topSlices(sumBy(watched, (row) => row.topic, (row) => row.count), topics)),
    breakdown(
      'lrn_views_by_language',
      fixedSlices(TUTORIAL_LANGUAGES, sumBy(watched, (row) => row.language, (row) => row.count))
    ),
    breakdown('lrn_completion', fixedSlices(COMPLETION_KEYS, completion), { ordered: true }),
    breakdown('lrn_ratings', fixedSlices(RATING_KEYS, ratings), { ordered: true }),
    breakdown('lrn_videos_by_topic', topSlices(published, topics), { scope: 'ALL_TIME', link: VIDEOS }),
  ];
}

/** The ten most watched videos of the period, ranked the way Support ranks them. */
function videoLeaderboard(
  rows: Engagement,
  views: ReadonlyMap<string, number>,
  videos: readonly LearningVideo[]
): AnalyticsLeaderboard {
  const plays = perVideo(rows.activity, (row) => row.plays);
  const shares = perVideo(rows.activity, (row) => row.shares);
  const likes = perVideo(rows.likes, valueOf);
  const saves = perVideo(rows.saves, valueOf);
  const rated = perVideo(rows.ratings, valueOf);
  const helpful = perVideo(rows.ratings, (row) => row.helpful);
  const ranked = videos
    .map((video) => {
      const at = (counts: ReadonlyMap<string, number>) => counts.get(video.id) ?? 0;
      return { video, at, views: at(views), plays: at(plays) };
    })
    .filter((row) => row.views + row.plays > 0)
    .sort((a, b) => b.views - a.views || b.plays - a.plays || a.video.title.localeCompare(b.video.title))
    .slice(0, 10);
  return {
    key: 'lrn_top_videos',
    columns: [
      { key: 'lrn_views', format: 'COUNT' },
      { key: 'lrn_plays', format: 'COUNT' },
      { key: 'lrn_likes', format: 'COUNT' },
      { key: 'lrn_saves', format: 'COUNT' },
      { key: 'lrn_shares', format: 'COUNT' },
      { key: 'lrn_helpful_rate', format: 'PERCENT' },
    ],
    rows: ranked.map(({ video, at, ...row }) => ({
      id: video.id,
      name: video.title,
      caption: video.topic_label,
      link: consoleLink('support', `/learnings/insights?learning=${video.id}`),
      values: [row.views, row.plays, at(likes), at(saves), at(shares), pct(at(helpful), at(rated))],
    })),
  };
}

export async function learningsAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const videos = await loadVideos();
  const ids = videos.map((video) => video._id);
  const [rows, clicks, viewers, viewersBefore] = await Promise.all([
    loadEngagement(window, ids),
    loadLinkClicks(window),
    countViewers(window.from, window.to, ids),
    countViewers(window.prevFrom, window.prevTo, ids),
  ]);
  const metrics = metricsOf(rows, clicks, window);
  const views = perVideo(rows.views, valueOf);
  return linkEverything(
    {
      kpis: learningKpis(metrics, [viewers, viewersBefore], videos.filter(isPublished).length),
      trends: learningTrends(metrics, window),
      breakdowns: learningBreakdowns(metrics, views, videos),
      leaderboard: videoLeaderboard(rows, views, videos),
    },
    PAGE
  );
}
