import { Schema, model, Types, type Document } from 'mongoose';

/** One member's like on one tutorial — the unique pair is the toggle's lock. */
export interface ITutorialLike extends Document {
  tutorial_id: Types.ObjectId;
  user_id: Types.ObjectId;
  created_at: Date;
}

const tutorialLikeSchema = new Schema<ITutorialLike>(
  {
    tutorial_id: { type: Schema.Types.ObjectId, ref: 'Tutorial', required: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);
tutorialLikeSchema.index({ tutorial_id: 1, user_id: 1 }, { unique: true });

export const TutorialLikeModel = model<ITutorialLike>('TutorialLike', tutorialLikeSchema);

/** A member's comment. Deleting one stamps `deleted_at`; the row stays. */
export interface ITutorialComment extends Document {
  tutorial_id: Types.ObjectId;
  user_id: Types.ObjectId;
  text: string;
  deleted_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const tutorialCommentSchema = new Schema<ITutorialComment>(
  {
    tutorial_id: { type: Schema.Types.ObjectId, ref: 'Tutorial', required: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true },
    deleted_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
// The comment drawer: one tutorial's live comments, newest first.
tutorialCommentSchema.index({ tutorial_id: 1, deleted_at: 1, created_at: -1 });

export const TutorialCommentModel = model<ITutorialComment>('TutorialComment', tutorialCommentSchema);

/**
 * "Watched": written once per (tutorial, member) — marking it again is a no-op,
 * so the tutorial's `view_count` counts unique viewers. `completed` is false for
 * a member who marked it watched from the menu without playing it through.
 */
export interface ITutorialView extends Document {
  tutorial_id: Types.ObjectId;
  user_id: Types.ObjectId;
  watched_at: Date;
  completed: boolean;
}

const tutorialViewSchema = new Schema<ITutorialView>(
  {
    tutorial_id: { type: Schema.Types.ObjectId, ref: 'Tutorial', required: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    watched_at: { type: Date, required: true },
    completed: { type: Boolean, default: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
tutorialViewSchema.index({ tutorial_id: 1, user_id: 1 }, { unique: true });

export const TutorialViewModel = model<ITutorialView>('TutorialView', tutorialViewSchema);

/** A member's bookmark — the unique pair is the toggle's lock. */
export interface ITutorialSave extends Document {
  tutorial_id: Types.ObjectId;
  user_id: Types.ObjectId;
  created_at: Date;
}

const tutorialSaveSchema = new Schema<ITutorialSave>(
  {
    tutorial_id: { type: Schema.Types.ObjectId, ref: 'Tutorial', required: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);
tutorialSaveSchema.index({ tutorial_id: 1, user_id: 1 }, { unique: true });

export const TutorialSaveModel = model<ITutorialSave>('TutorialSave', tutorialSaveSchema);

/** "Was this helpful?" — one answer per member, changeable and removable. */
export interface ITutorialRating extends Document {
  tutorial_id: Types.ObjectId;
  user_id: Types.ObjectId;
  helpful: boolean;
  created_at: Date;
  updated_at: Date;
}

const tutorialRatingSchema = new Schema<ITutorialRating>(
  {
    tutorial_id: { type: Schema.Types.ObjectId, ref: 'Tutorial', required: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    helpful: { type: Boolean, required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
tutorialRatingSchema.index({ tutorial_id: 1, user_id: 1 }, { unique: true });

export const TutorialRatingModel = model<ITutorialRating>('TutorialRating', tutorialRatingSchema);

/** What a member did with a video that is not a state of its own. */
export const TUTORIAL_ACTIVITY_KINDS = ['PLAY', 'SHARE', 'DOWNLOAD'] as const;
export type TutorialActivityKind = (typeof TUTORIAL_ACTIVITY_KINDS)[number];

/**
 * One row per member, video, kind and day. The unique index is what makes a
 * retried or repeated call count once, so the totals count people, not taps.
 */
export interface ITutorialActivity extends Document {
  tutorial_id: Types.ObjectId;
  user_id: Types.ObjectId;
  kind: TutorialActivityKind;
  /** The day it happened on in the app timezone, `yyyy-MM-dd`. */
  day: string;
  created_at: Date;
}

const tutorialActivitySchema = new Schema<ITutorialActivity>(
  {
    tutorial_id: { type: Schema.Types.ObjectId, ref: 'Tutorial', required: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, enum: TUTORIAL_ACTIVITY_KINDS, required: true },
    day: { type: String, required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);
tutorialActivitySchema.index({ tutorial_id: 1, user_id: 1, kind: 1, day: 1 }, { unique: true });
// The insights window: every row of the range, then grouped by kind.
tutorialActivitySchema.index({ day: 1, kind: 1 });

export const TutorialActivityModel = model<ITutorialActivity>('TutorialActivity', tutorialActivitySchema);
