import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import {
  dayOf,
  inWindow,
  percent,
  seriesOf,
  windowOf,
  type AnalyticsWindow,
} from '@modules/crm/marketing/analytics/marketingAnalytics.window';
import { ShortLinkModel } from '@modules/crm/marketing/shortLink.model';
import { ShortLinkClickModel } from '@modules/crm/marketing/shortLinkClick.model';
import { shareKey } from '@modules/crm/marketing/shortLink.share';
import { TutorialModel, TutorialTopicModel } from './tutorial.model';
import {
  TutorialActivityModel,
  TutorialCommentModel,
  TutorialLikeModel,
  TutorialRatingModel,
  TutorialSaveModel,
  TutorialViewModel,
} from './tutorialEngagement.model';
import { notFound, toObjectId } from './tutorial.mappers';

/**
 * Support › Learnings › Insights: what members did with the videos over a range
 * of days — every number counted from the engagement rows themselves, so a
 * range, a single video and the all-time table can never disagree.
 */

export interface TutorialInsightsArgs {
  from: string;
  to: string;
  tutorial_id?: string | null;
}

/** The figures a range is reported in, in the order the dashboard shows them. */
export const INSIGHT_METRICS = [
  'plays',
  'views',
  'likes',
  'comments',
  'saves',
  'shares',
  'downloads',
  'helpful',
  'not_helpful',
] as const;
export type InsightMetric = (typeof INSIGHT_METRICS)[number];

/** Read through the one `aggregate` every engagement model has. */
interface Aggregates {
  aggregate<T>(pipeline: Record<string, unknown>[]): Promise<T[]>;
}

interface Source {
  model: Aggregates;
  match: Record<string, unknown>;
  /** The day a row belongs to, as an aggregation expression. */
  day: unknown;
}

interface Row {
  _id: { day: string; tutorial_id: Types.ObjectId };
  value: number;
}

const TOP_LIMIT = 20;

function sourcesFor(window: AnalyticsWindow): Record<InsightMetric, Source> {
  const range = inWindow(window);
  const dated = (model: unknown, field: string, match: Record<string, unknown> = {}): Source => ({
    model: model as Aggregates,
    match: { [field]: range, ...match },
    day: dayOf(window, `$${field}`),
  });
  const activity = (kind: string): Source => ({
    model: TutorialActivityModel as unknown as Aggregates,
    match: { kind, day: { $gte: window.from, $lte: window.to } },
    day: '$day',
  });
  return {
    plays: activity('PLAY'),
    views: dated(TutorialViewModel, 'watched_at'),
    likes: dated(TutorialLikeModel, 'created_at'),
    comments: dated(TutorialCommentModel, 'created_at', { deleted_at: null }),
    saves: dated(TutorialSaveModel, 'created_at'),
    shares: activity('SHARE'),
    downloads: activity('DOWNLOAD'),
    helpful: dated(TutorialRatingModel, 'updated_at', { helpful: true }),
    not_helpful: dated(TutorialRatingModel, 'updated_at', { helpful: false }),
  };
}

const rowsOf = (source: Source, only: Record<string, unknown>) =>
  source.model.aggregate<Row>([
    { $match: { ...source.match, ...only } },
    { $group: { _id: { day: source.day, tutorial_id: '$tutorial_id' }, value: { $sum: 1 } } },
  ]);

const total = (rows: readonly Row[]) => rows.reduce((sum, row) => sum + row.value, 0);

/** Rows summed by one key. */
function sumBy(rows: readonly Row[], keyOf: (row: Row) => string): Map<string, number> {
  const sums = new Map<string, number>();
  for (const row of rows) {
    const key = keyOf(row);
    sums.set(key, (sums.get(key) ?? 0) + row.value);
  }
  return sums;
}

/** Days in window order, from summed rows. */
const daily = (window: AnalyticsWindow, rows: readonly Row[]) =>
  seriesOf(
    window,
    [...sumBy(rows, (row) => row._id.day)].map(([_id, value]) => ({ _id, value }))
  );

/** Clicks the tracked share links brought in. */
async function linkClicks(window: AnalyticsWindow, tutorialId: string | null): Promise<number> {
  const filter = tutorialId ? { share_key: shareKey('TUTORIAL', tutorialId) } : { share_target: 'TUTORIAL' as const };
  const links = await ShortLinkModel.find(filter).select('_id').lean();
  if (links.length === 0) return 0;
  return ShortLinkClickModel.countDocuments({
    short_link_id: { $in: links.map((link) => link._id) },
    clicked_at: inWindow(window),
  });
}

/** How many people, and how many of their views were played to the end. */
async function people(window: AnalyticsWindow, only: Record<string, unknown>) {
  const match = { watched_at: inWindow(window), ...only };
  const [viewers, completed] = await Promise.all([
    TutorialViewModel.distinct('user_id', match),
    TutorialViewModel.countDocuments({ ...match, completed: { $ne: false } }),
  ]);
  return { unique_viewers: viewers.length, completed_views: completed };
}

type MetricRows = Record<InsightMetric, Row[]>;

interface TutorialFacts {
  _id: Types.ObjectId;
  title: string;
  thumbnail_url?: string;
  topic: string;
  language: string;
  status: string;
  audience?: string;
  portal?: string | null;
}

/** The per-video figures, most watched first. */
function topTutorials(rows: MetricRows, tutorials: readonly TutorialFacts[]) {
  const byTutorial = Object.fromEntries(
    INSIGHT_METRICS.map((metric) => [metric, sumBy(rows[metric], (row) => String(row._id.tutorial_id))])
  ) as Record<InsightMetric, Map<string, number>>;
  const listed = tutorials.map((doc) => {
    const id = String(doc._id);
    const figures = Object.fromEntries(
      INSIGHT_METRICS.map((metric) => [metric, byTutorial[metric].get(id) ?? 0])
    ) as Record<InsightMetric, number>;
    return {
      tutorial_id: id,
      title: doc.title,
      thumbnail_url: doc.thumbnail_url ?? '',
      status: doc.status,
      // A video saved before the field is a member one.
      audience: doc.audience ?? 'PUBLIC',
      portal: doc.portal ?? null,
      ...figures,
    };
  });
  listed.sort((a, b) => b.views - a.views || b.plays - a.plays || a.title.localeCompare(b.title));
  return listed.slice(0, TOP_LIMIT);
}

/** Views and plays grouped by a property of the video. */
function breakdown(rows: MetricRows, tutorials: readonly TutorialFacts[], keyOf: (doc: TutorialFacts) => string, label: (key: string) => string) {
  const keyById = new Map(tutorials.map((doc) => [String(doc._id), keyOf(doc)]));
  const keyOfRow = (row: Row) => keyById.get(String(row._id.tutorial_id)) ?? '';
  const views = sumBy(rows.views, keyOfRow);
  const plays = sumBy(rows.plays, keyOfRow);
  const keys = [...new Set(keyById.values())];
  const list = keys.map((key) => ({ key, label: label(key), views: views.get(key) ?? 0, plays: plays.get(key) ?? 0 }));
  list.sort((a, b) => b.views - a.views || a.label.localeCompare(b.label));
  return list;
}

/** The videos the report covers: every one, or the one asked for. */
async function coveredTutorials(tutorialId: string | null): Promise<TutorialFacts[]> {
  const fields = 'title thumbnail_url topic language status audience portal';
  if (!tutorialId) return TutorialModel.find({}).select(fields).lean<TutorialFacts[]>();
  const doc = await TutorialModel.findById(toObjectId(tutorialId, 'tutorial_id')).select(fields).lean<TutorialFacts>();
  if (!doc) throw notFound('Tutorial');
  return [doc];
}

export const tutorialInsightsService = {
  async report(args: TutorialInsightsArgs) {
    if (!args.from || !args.to) {
      throw new GraphQLError('Pick the first and last day', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const window = windowOf({ from: args.from, to: args.to });
    const tutorialId = args.tutorial_id?.trim() || null;
    const tutorials = await coveredTutorials(tutorialId);
    const only = { tutorial_id: { $in: tutorials.map((doc) => doc._id) } };
    const sources = sourcesFor(window);
    const [lists, viewers, link_clicks, topics] = await Promise.all([
      Promise.all(INSIGHT_METRICS.map((metric) => rowsOf(sources[metric], only))),
      people(window, only),
      linkClicks(window, tutorialId),
      TutorialTopicModel.find({}).select('key label').lean<{ key: string; label: string }[]>(),
    ]);
    const rows = Object.fromEntries(INSIGHT_METRICS.map((metric, index) => [metric, lists[index]])) as MetricRows;
    const totals = Object.fromEntries(INSIGHT_METRICS.map((metric) => [metric, total(rows[metric])])) as Record<
      InsightMetric,
      number
    >;
    const series = Object.fromEntries(INSIGHT_METRICS.map((metric) => [metric, daily(window, rows[metric])])) as Record<
      InsightMetric,
      number[]
    >;
    const topicLabels = new Map(topics.map((topic) => [topic.key, topic.label]));
    return {
      from: window.from,
      to: window.to,
      published_tutorials: tutorials.filter((doc) => doc.status === 'PUBLISHED').length,
      total_tutorials: tutorials.length,
      ...totals,
      ...viewers,
      link_clicks,
      // Never above 100%: a member can finish a video they started on an earlier day.
      completion_rate: Math.min(100, percent(viewers.completed_views, totals.plays)),
      helpful_rate: percent(totals.helpful, totals.helpful + totals.not_helpful),
      daily: window.days.map((date, index) => ({
        date,
        ...(Object.fromEntries(INSIGHT_METRICS.map((metric) => [metric, series[metric][index]])) as Record<
          InsightMetric,
          number
        >),
      })),
      top_tutorials: topTutorials(rows, tutorials),
      by_topic: breakdown(rows, tutorials, (doc) => doc.topic, (key) => topicLabels.get(key) ?? key),
      by_language: breakdown(rows, tutorials, (doc) => doc.language, (key) => key),
    };
  },
};
