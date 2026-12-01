import type { Types } from 'mongoose';
import { TutorialModel } from './tutorial.model';
import { notFound, toObjectId } from './tutorial.mappers';

/** The denormalised counters on a tutorial. */
export type TutorialCounter =
  | 'like_count'
  | 'comment_count'
  | 'view_count'
  | 'play_count'
  | 'share_count'
  | 'download_count'
  | 'save_count'
  | 'helpful_count'
  | 'not_helpful_count';

/** Only a PUBLISHED tutorial can be liked, saved, rated, shared, commented on or watched. */
export async function requirePublished(id: string): Promise<Types.ObjectId> {
  const _id = toObjectId(id, 'tutorial_id');
  const exists = await TutorialModel.exists({ _id, status: 'PUBLISHED' });
  if (!exists) throw notFound('Tutorial');
  return _id;
}

/** The counter as it stands now, never below zero. */
export async function countOf(_id: Types.ObjectId, field: TutorialCounter): Promise<number> {
  const doc = await TutorialModel.findById(_id).select(field).lean<Record<string, number>>();
  return Math.max(0, doc?.[field] ?? 0);
}

/** One up. */
export const countUp = (_id: Types.ObjectId, field: TutorialCounter) =>
  TutorialModel.updateOne({ _id }, { $inc: { [field]: 1 } });

/** One down, and never past zero. */
export const countDown = (_id: Types.ObjectId, field: TutorialCounter) =>
  TutorialModel.updateOne({ _id, [field]: { $gt: 0 } }, { $inc: { [field]: -1 } });
