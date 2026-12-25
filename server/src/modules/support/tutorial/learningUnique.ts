import type { PipelineStage, Types } from 'mongoose';
import { DEFAULT_PAIR_LANGUAGE, VIDEO_KEY_EXPR } from './learning.constants';
import type { PlaylistRename } from './learningCatalog';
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
  /** Playlist names to show (and sort by) instead, on a video that lacks the preferred language. */
  rename?: readonly PlaylistRename[];
}

interface Picked {
  _id: Types.ObjectId;
  playlist?: string | null;
  _views: number;
  _likes: number;
  _comments: number;
  _languages: string[];
}

/** The playlist each non-preferred pick is listed under, as a pipeline stage; none when nothing is renamed. */
function renameStages(rename: readonly PlaylistRename[]): PipelineStage.AddFields[] {
  if (rename.length === 0) return [];
  const branches = rename.map(({ portal, from, to }) => ({
    case: { $and: [{ $eq: ['$_rank', 1] }, { $eq: ['$portal', { $literal: portal }] }, { $eq: ['$playlist', { $literal: from }] }] },
    then: { $literal: to },
  }));
  return [{ $addFields: { playlist: { $switch: { branches, default: '$playlist' } } } }];
}

/**
 * The page of chosen recordings, in order, how many videos match, and, by
 * recording id, the one language of a video that has no other (else null).
 */
export async function uniqueRows({ filter, sort, skip, limit, language, rename = [] }: UniqueArgs): Promise<[ITutorial[], number, Map<string, string | null>]> {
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
        languages: { $addToSet: '$language' },
      },
    },
    { $replaceRoot: { newRoot: { $mergeObjects: ['$pick', { _views: '$views', _likes: '$likes', _comments: '$comments', _languages: '$languages' }] } } },
    ...renameStages(rename),
    { $sort: { ...sort, _id: 1 } },
    {
      $facet: {
        page: [{ $skip: skip }, { $limit: limit }, { $project: { _id: 1, playlist: 1, _views: 1, _likes: 1, _comments: 1, _languages: 1 } }],
        total: [{ $count: 'n' }],
      },
    },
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
    doc.playlist = row.playlist ?? '';
    return [doc];
  });
  const only = new Map(picked.map((row) => [String(row._id), row._languages.length === 1 ? row._languages[0] : null]));
  return [ordered, facet?.total[0]?.n ?? 0, only];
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
