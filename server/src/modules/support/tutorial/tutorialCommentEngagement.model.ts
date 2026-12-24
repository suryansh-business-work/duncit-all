import { Schema, model, type Document, type Types } from 'mongoose';

/** One member's like on one comment — the unique pair is the toggle's lock. */
export interface ITutorialCommentLike extends Document {
  comment_id: Types.ObjectId;
  tutorial_id: Types.ObjectId;
  user_id: Types.ObjectId;
  created_at: Date;
}

const tutorialCommentLikeSchema = new Schema<ITutorialCommentLike>(
  {
    comment_id: { type: Schema.Types.ObjectId, ref: 'TutorialComment', required: true },
    tutorial_id: { type: Schema.Types.ObjectId, ref: 'Tutorial', required: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);
tutorialCommentLikeSchema.index({ comment_id: 1, user_id: 1 }, { unique: true });

export const TutorialCommentLikeModel = model<ITutorialCommentLike>('TutorialCommentLike', tutorialCommentLikeSchema);

/**
 * One row per member, comment and day, like a video's share: the unique index is
 * what makes a retried or repeated call count once, so the total counts people.
 */
export interface ITutorialCommentShare extends Document {
  comment_id: Types.ObjectId;
  tutorial_id: Types.ObjectId;
  user_id: Types.ObjectId;
  /** The day it happened on in the app timezone, `yyyy-MM-dd`. */
  day: string;
  created_at: Date;
}

const tutorialCommentShareSchema = new Schema<ITutorialCommentShare>(
  {
    comment_id: { type: Schema.Types.ObjectId, ref: 'TutorialComment', required: true },
    tutorial_id: { type: Schema.Types.ObjectId, ref: 'Tutorial', required: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    day: { type: String, required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);
tutorialCommentShareSchema.index({ comment_id: 1, user_id: 1, day: 1 }, { unique: true });

export const TutorialCommentShareModel = model<ITutorialCommentShare>('TutorialCommentShare', tutorialCommentShareSchema);
