import type { Types } from 'mongoose';
import { DEFAULT_PAIR_LANGUAGE, VIDEO_KEY_EXPR } from './learning.constants';
import { TutorialModel, type ITutorial } from './tutorial.model';
import { TutorialViewModel } from './tutorialEngagement.model';
import type { ViewerFlags } from './tutorial.mappers';

/**
 * A list with ONE row per video. The English and Hindi recordings of a video
 * share a pair_key; a list asked for `unique` shows the recording in the
 * preferred language (English unless told otherwise) and falls back to the
 * other one when only that exists. A row with no pair_key is its own video.
 * Paged and counted over the videos, so a page never shows half a pair.
 */
export interface UniqueArgs {
  filter: Record<string, unknown>;
  /** The list's own order, applied to the chosen recordings. */
  sort: Record<string, 1 | -1>;
  skip: number;
  limit: number;
  language?: string | null;
}

interface Picked {
  _id: Types.ObjectId;
  _views: number;
  _likes: number;
  _comments: number;
}

/** The page of chosen recordings, in order, and how many videos match. */
export async function uniqueRows({ filter, sort, skip, limit, language }: UniqueArgs): Promise<[ITutorial[], number]> {
  const preferred = language || DEFAULT_PAIR_LANGUAGE;
  const [facet] = await TutorialModel.aggregate<{ page: Picked[]; total: { n: number }[] }>([
    { $match: filter },
    { $addFields: { _video: VIDEO_KEY_EXPR, _rank: { $cond: [{ $eq: ['$language', preferred] }, 0, 1] } } },
    { $sort: { _video: 1, _rank: 1, sort_order: 1, created_at: -1, _id: 1 } },
    // The numbers of the video are those of both its recordings together.
    {
      $group: {
        _id: '$_video',
        pick: { $first: '$$ROOT' },
        views: { $sum: '$view_count' },
        likes: { $sum: '$like_count' },
        comments: { $sum: '$comment_count' },
      },
    },
    { $replaceRoot: { newRoot: { $mergeObjects: ['$pick', { _views: '$views', _likes: '$likes', _comments: '$comments' }] } } },
    { $sort: { ...sort, _id: 1 } },
    { $facet: { page: [{ $skip: skip }, { $limit: limit }, { $project: { _id: 1, _views: 1, _likes: 1, _comments: 1 } }], total: [{ $count: 'n' }] } },
  ]);
  const picked = facet?.page ?? [];
  const docs = await TutorialModel.find({ _id: { $in: picked.map((row) => row._id) } });
  const byId = new Map(docs.map((doc) => [String(doc._id), doc]));
  const ordered = picked.flatMap((row) => {
    const doc = byId.get(String(row._id));
    if (!doc) return [];
    // Output only: these documents are read out and never saved.
    doc.view_count = row._views;
    doc.like_count = row._likes;
    doc.comment_count = row._comments;
    return [doc];
  });
  return [ordered, facet?.total[0]?.n ?? 0];
}

/**
 * On a list with one row per video, a row is watched when any recording of its
 * video was: a person who watched the Hindi recording has watched the video the
 * English row stands for.
 */
export async function withPairWatched(flags: ViewerFlags, viewer: Types.ObjectId, docs: readonly ITutorial[]): Promise<ViewerFlags> {
  const keys = [...new Set(docs.flatMap((doc) => (doc.pair_key ? [doc.pair_key] : [])))];
  if (keys.length === 0) return flags;
  const recordings = await TutorialModel.find({ pair_key: { $in: keys }, status: 'PUBLISHED' }).select('_id pair_key').lean();
  const views = await TutorialViewModel.find({ user_id: viewer, tutorial_id: { $in: recordings.map((doc) => doc._id) } })
    .select('tutorial_id')
    .lean<{ tutorial_id: Types.ObjectId }[]>();
  const seen = new Set(views.map((row) => String(row.tutorial_id)));
  const watchedKeys = new Set(recordings.flatMap((doc) => (doc.pair_key && seen.has(String(doc._id)) ? [doc.pair_key] : [])));
  const pairs = docs.flatMap((doc) => (doc.pair_key && watchedKeys.has(doc.pair_key) ? [String(doc._id)] : []));
  return { ...flags, watched: new Set([...flags.watched, ...pairs]) };
}
