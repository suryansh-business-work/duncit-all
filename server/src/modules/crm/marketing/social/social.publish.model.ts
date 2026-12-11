import { Schema, model, type InferSchemaType } from 'mongoose';
import {
  SOCIAL_IDEA_FORMATS,
  SOCIAL_IDEA_STATUSES,
  SOCIAL_MEDIA_TYPES,
  SOCIAL_PLATFORMS,
  SOCIAL_POST_TYPES,
  SOCIAL_PUBLISH_STATUSES,
  SOCIAL_TARGET_STATUSES,
  REEL_TRIALS,
} from './social.types';

const timestamps = { createdAt: 'created_at', updatedAt: 'updated_at' } as const;

/** One network a post goes to; each is published — and fails — on its own. */
const targetSchema = new Schema(
  {
    account_id: { type: String, required: true },
    platform: { type: String, enum: SOCIAL_PLATFORMS, required: true },
    status: { type: String, enum: SOCIAL_TARGET_STATUSES, default: 'PENDING' },
    external_id: { type: String, default: '' },
    permalink: { type: String, default: '' },
    error: { type: String, default: '' },
    published_at: { type: Date, default: null },
    /** Sends tried so far; a passing failure (rate limit, network) is tried again until MAX_ATTEMPTS. Absent: none yet. */
    attempts: { type: Number },
    /** The post went out but its Instagram first comment did not; why. Absent when it went, or there was none. */
    first_comment_error: { type: String },
  },
  { _id: false }
);

/** One network's own caption, in place of the post's text there. */
const captionSchema = new Schema(
  {
    platform: { type: String, enum: SOCIAL_PLATFORMS, required: true },
    text: { type: String, required: true },
  },
  { _id: false }
);

/** Instagram's own settings of a post; only those set are stored (see social.publish.instagram). */
const instagramSchema = new Schema(
  {
    alt_text: { type: String },
    cover_url: { type: String },
    thumb_offset_ms: { type: Number },
    share_to_feed: { type: Boolean },
    audio_name: { type: String },
    trial: { type: String, enum: REEL_TRIALS },
  },
  { _id: false }
);

/** One picture or clip of a post, in the order they show. */
const mediaSchema = new Schema(
  {
    url: { type: String, required: true },
    type: { type: String, enum: SOCIAL_MEDIA_TYPES, required: true },
    // What the composer measured, for the shape and length rules; absent when it could not.
    width: { type: Number },
    height: { type: Number },
    duration_s: { type: Number },
  },
  { _id: false }
);

/**
 * A post written in Duncit — Buffer's queue item. One text and its media go
 * to every target; the post's status is the sum of its targets'.
 *
 * `media` is every piece in order (two or more make a carousel); `media_url`
 * and `media_type` are always written as its first item, so the calendar, the
 * syncs and every reader of one piece of media keep working.
 */
const scheduledPostSchema = new Schema(
  {
    text: { type: String, default: '' },
    media: { type: [mediaSchema], default: [] },
    media_url: { type: String, default: '' },
    media_type: { type: String, enum: [...SOCIAL_MEDIA_TYPES, null], default: null },
    status: { type: String, enum: SOCIAL_PUBLISH_STATUSES, default: 'DRAFT', index: true },
    /** When it goes out. Null for a draft with no date yet. */
    scheduled_at: { type: Date, default: null, index: true },
    published_at: { type: Date, default: null },
    targets: { type: [targetSchema], default: [] },
    /** The AI idea this post was written from, if any. */
    idea_id: { type: String, default: '' },
    /** The Reel Studio project the posted reel was cut in; its analytics read back through this. */
    reel_project_id: { type: String, default: '', index: true },
    /** The pod a Pod promotion made this post for; its tracking figures read back through it. */
    pod_id: { type: String, default: '', index: true },
    /** The social campaign this post belongs to; its links are that campaign's, and its figures read back through it. */
    campaign_id: { type: String, default: '', index: true },
    /** Instagram usernames invited as collaborators (Instagram only, at most 3). */
    collaborators: { type: [String], default: [] },
    /** What the team files the post under on the calendar; absent on a post stored before labels. */
    labels: { type: [String], default: [] },
    /** FEED, REEL or STORY; absent on posts written before post types, which are feed posts. */
    post_type: { type: String, enum: SOCIAL_POST_TYPES },
    /** Per-network captions in place of `text`; absent when every network gets the same text. */
    captions: { type: [captionSchema], default: undefined },
    /** Posted under the Instagram feed post or reel once it is out; absent when there is none. */
    first_comment: { type: String },
    /** Picture alt text and reel settings for Instagram; absent when none were set or no Instagram account is picked. */
    instagram: { type: instagramSchema, default: undefined },
    /** A reviewer must say yes before it goes out; once they have, it stays true as the record of that. */
    needs_approval: { type: Boolean, default: false },
    /** Why the reviewer sent it back; shown to the author on the draft. */
    review_note: { type: String, default: '' },
    /** The marketing run that waited for the decision; the publish run hangs under it. */
    approval_run_id: { type: String, default: '' },
    /** The key its creator sent so a retried create answers this post instead of making a second; absent when none. */
    idempotency_key: { type: String },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    updated_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps }
);
// The publisher's claim query: the oldest due post still waiting.
scheduledPostSchema.index({ status: 1, scheduled_at: 1 });
// The dashboard and Marketing › Analytics count what went out in a window.
scheduledPostSchema.index({ status: 1, published_at: -1 });
// Social campaigns follow whichever of their posts changed last, every minute.
scheduledPostSchema.index({ updated_at: -1 });
// One post per creator and key: the same create sent twice makes one post. Posts without a key are not in it.
scheduledPostSchema.index({ created_by: 1, idempotency_key: 1 }, { unique: true, partialFilterExpression: { idempotency_key: { $type: 'string' } } });

/** An AI-suggested post, kept so the team can pick it up later — Buffer's Ideas board. */
const ideaSchema = new Schema(
  {
    title: { type: String, required: true },
    caption: { type: String, default: '' },
    hashtags: { type: [String], default: [] },
    platforms: { type: [String], enum: SOCIAL_PLATFORMS, default: [] },
    format: { type: String, enum: SOCIAL_IDEA_FORMATS, default: 'TEXT' },
    why: { type: String, default: '' },
    /** What the marketer asked for — shown with the idea so its context survives. */
    brief: { type: String, default: '' },
    status: { type: String, enum: SOCIAL_IDEA_STATUSES, default: 'NEW', index: true },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps }
);

export type SocialScheduledPostDoc = InferSchemaType<typeof scheduledPostSchema> & { _id: any };
export type SocialIdeaDoc = InferSchemaType<typeof ideaSchema> & { _id: any };

export const SocialScheduledPostModel = model('SocialScheduledPost', scheduledPostSchema);
export const SocialIdeaModel = model('SocialIdea', ideaSchema);
