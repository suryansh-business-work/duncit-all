import type { PipelineStage, Types } from 'mongoose';
import { ShortLinkModel } from '@modules/crm/marketing/shortLink.model';
import { ShortLinkClickModel } from '@modules/crm/marketing/shortLinkClick.model';
import {
  TutorialModel,
  TutorialTopicModel,
  type TutorialLanguage,
  type TutorialStatus,
} from '@modules/support/tutorial/tutorial.model';
import {
  TutorialActivityModel,
  TutorialCommentModel,
  TutorialLikeModel,
  TutorialRatingModel,
  TutorialSaveModel,
  TutorialViewModel,
} from '@modules/support/tutorial/tutorialEngagement.model';
import { perDay, whenTrue, type CountRow, type PeriodDayKey } from './aggregates';
import { dayKeyExpr, dayKeyIn, inEitherPeriod, inRange, type AnalyticsWindow } from './window';

/**
 * What the Learnings analytics page reads: the engagement rows Support >
 * Learnings > Insights counts, for the videos that still exist, so a figure
 * here and the one Support sees agree.
 */

interface VideoFacts {
  _id: Types.ObjectId;
  title: string;
  topic: string;
  language: TutorialLanguage;
  status: TutorialStatus;
}

export interface LearningVideo extends VideoFacts {
  id: string;
  topic_label: string;
}

/** Rows of one day and one video, marked with the period they fell in. */
interface VideoDay {
  _id: PeriodDayKey & { tutorial: Types.ObjectId };
}

export interface EngagementRow extends VideoDay {
  value: number;
}

export interface ViewRow extends EngagementRow {
  completed: number;
}

export interface RatingRow extends EngagementRow {
  helpful: number;
}

export interface ActivityRow extends VideoDay {
  plays: number;
  shares: number;
  downloads: number;
}

const ROW_COUNT = { value: { $sum: 1 } };

const groupByVideoDay = (
  field: string,
  window: AnalyticsWindow,
  sums: Record<string, object>
): PipelineStage => ({
  $group: {
    _id: {
      day: dayKeyExpr(field, window.zone),
      current: { $gte: [`$${field}`, window.from] },
      tutorial: '$tutorial_id',
    },
    ...sums,
  },
});

/** Rows of the listed videos whose `field` falls in either period, summed per day and video. */
const videoDays = (
  field: string,
  window: AnalyticsWindow,
  ids: readonly Types.ObjectId[],
  sums: Record<string, object> = ROW_COUNT
): PipelineStage[] => [
  { $match: { ...inEitherPeriod(field, window), tutorial_id: { $in: ids } } },
  groupByVideoDay(field, window, sums),
];

/** Plays, shares and downloads carry the calendar day they count for, which is what is indexed. */
const activityBetween = (from: Date, to: Date, zone: string) => ({
  day: { $gte: dayKeyIn(from, zone), $lte: dayKeyIn(to, zone) },
  created_at: inRange(from, to),
});

const activityDays = (window: AnalyticsWindow, ids: readonly Types.ObjectId[]): PipelineStage[] => [
  {
    $match: {
      $or: [
        activityBetween(window.from, window.to, window.zone),
        activityBetween(window.prevFrom, window.prevTo, window.zone),
      ],
      tutorial_id: { $in: ids },
    },
  },
  groupByVideoDay('created_at', window, {
    plays: whenTrue({ $eq: ['$kind', 'PLAY'] }),
    shares: whenTrue({ $eq: ['$kind', 'SHARE'] }),
    downloads: whenTrue({ $eq: ['$kind', 'DOWNLOAD'] }),
  }),
];

/**
 * Every video with its topic's name, drafts included: one unpublished since it
 * was watched keeps its figures. A topic removed since is named by its key.
 */
export async function loadVideos(): Promise<LearningVideo[]> {
  const [videos, topics] = await Promise.all([
    TutorialModel.find({}).select('title topic language status').lean<VideoFacts[]>(),
    TutorialTopicModel.find({}).select('key label').lean<Array<{ key: string; label: string }>>(),
  ]);
  const labels = new Map(topics.map((topic) => [topic.key, topic.label]));
  return videos.map((video) => ({
    ...video,
    id: video._id.toHexString(),
    topic_label: labels.get(video.topic) ?? video.topic,
  }));
}

/** What members did with the listed videos, per day, in both periods. */
export async function loadEngagement(window: AnalyticsWindow, ids: readonly Types.ObjectId[]) {
  const [views, likes, saves, comments, ratings, activity] = await Promise.all([
    TutorialViewModel.aggregate<ViewRow>(
      videoDays('watched_at', window, ids, { ...ROW_COUNT, completed: whenTrue({ $ne: ['$completed', false] }) })
    ),
    TutorialLikeModel.aggregate<EngagementRow>(videoDays('created_at', window, ids)),
    TutorialSaveModel.aggregate<EngagementRow>(videoDays('created_at', window, ids)),
    TutorialCommentModel.aggregate<EngagementRow>([
      { $match: { deleted_at: null } },
      ...videoDays('created_at', window, ids),
    ]),
    TutorialRatingModel.aggregate<RatingRow>(
      videoDays('updated_at', window, ids, { ...ROW_COUNT, helpful: whenTrue({ $eq: ['$helpful', true] }) })
    ),
    TutorialActivityModel.aggregate<ActivityRow>(activityDays(window, ids)),
  ]);
  return { views, likes, saves, comments, ratings, activity };
}

export type Engagement = Awaited<ReturnType<typeof loadEngagement>>;

/** How many different members watched something. */
export async function countViewers(from: Date, to: Date, ids: readonly Types.ObjectId[]): Promise<number> {
  const [row] = await TutorialViewModel.aggregate<{ count: number }>([
    { $match: { watched_at: inRange(from, to), tutorial_id: { $in: ids } } },
    { $group: { _id: '$user_id' } },
    { $count: 'count' },
  ]);
  return row?.count ?? 0;
}

/** Clicks the tracked share links of every video brought in, per day. */
export async function loadLinkClicks(window: AnalyticsWindow): Promise<CountRow[]> {
  const links = await ShortLinkModel.find({ share_target: 'TUTORIAL' })
    .select('_id')
    .lean<Array<{ _id: Types.ObjectId }>>();
  if (links.length === 0) return [];
  return ShortLinkClickModel.aggregate<CountRow>([
    { $match: { short_link_id: { $in: links.map((link) => link._id) } } },
    ...perDay('clicked_at', window),
  ]);
}
