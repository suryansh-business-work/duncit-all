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

/** Replies nest this deep: 0 a comment, 1 a reply, 2 a reply to a reply. */
export const TUTORIAL_COMMENT_MAX_DEPTH = 2;

/**
 * A member's comment or reply. Removing one that nobody answered stamps
 * `deleted_at` and it vanishes; removing one that has replies stamps
 * `removed_at` instead, so it stays as "removed" and its replies keep their
 * place. A row written before replies existed has none of the new fields, which
 * read as a live top-level comment with no likes.
 */
export interface ITutorialComment extends Document {
  tutorial_id: Types.ObjectId;
  user_id: Types.ObjectId;
  text: string;
  /** The comment this answers, null for a top-level one; a reply to a depth-2 comment hangs on that comment's own parent. */
  parent_id: Types.ObjectId | null;
  depth: number;
  /** Replies still on show (a removed one that has replies of its own counts until it goes). */
  reply_count: number;
  like_count: number;
  share_count: number;
  edited_at: Date | null;
  deleted_at: Date | null;
  removed_at: Date | null;
  /** Who removed it: its author, or the moderator's account. */
  removed_by: Types.ObjectId | null;
  removed_reason: string;
  created_at: Date;
  updated_at: Date;
}

const tutorialCommentSchema = new Schema<ITutorialComment>(
  {
    tutorial_id: { type: Schema.Types.ObjectId, ref: 'Tutorial', required: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true },
    parent_id: { type: Schema.Types.ObjectId, ref: 'TutorialComment', default: null },
    depth: { type: Number, default: 0, min: 0, max: TUTORIAL_COMMENT_MAX_DEPTH },
    reply_count: { type: Number, default: 0, min: 0 },
    like_count: { type: Number, default: 0, min: 0 },
    share_count: { type: Number, default: 0, min: 0 },
    edited_at: { type: Date, default: null },
    deleted_at: { type: Date, default: null },
    removed_at: { type: Date, default: null },
    removed_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    removed_reason: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
// The comment drawer: one tutorial's live comments, newest first.
tutorialCommentSchema.index({ tutorial_id: 1, deleted_at: 1, created_at: -1 });
// One thread level (top-level is parent_id null, replies the parent's id), newest or oldest first.
tutorialCommentSchema.index({ tutorial_id: 1, parent_id: 1, deleted_at: 1, created_at: -1 });
// The same level, most liked first.
tutorialCommentSchema.index({ tutorial_id: 1, parent_id: 1, deleted_at: 1, like_count: -1, created_at: -1 });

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
