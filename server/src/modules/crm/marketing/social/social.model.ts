import { Schema, model, type InferSchemaType } from 'mongoose';
import {
  SOCIAL_COMMENT_ACTIONS,
  SOCIAL_COMMENT_AUTOMATION_REASONS,
  SOCIAL_COMMENT_AUTOMATION_STATES,
  SOCIAL_COMMENT_REMOVALS,
} from './social.comment.types';
import {
  SOCIAL_ACCOUNT_STATUSES,
  SOCIAL_AI_STATUSES,
  SOCIAL_INBOX_STATUSES,
  SOCIAL_PLATFORMS,
  SOCIAL_PROVIDERS,
  SOCIAL_REVIEW_STATUSES,
  SOCIAL_SENTIMENTS,
  SOCIAL_SEVERITIES,
} from './social.types';

const timestamps = { createdAt: 'created_at', updatedAt: 'updated_at' } as const;

/**
 * One connected account — a Page, a channel, a profile.
 *
 * Tokens are `select: false`: nothing reads them unless it asks by name, so a
 * list or a GraphQL projection can never carry one out of the server. They are
 * also sealed (social.tokens.ts) before they are written, so a dump of the
 * collection holds ciphertext, not credentials.
 */
const accountSchema = new Schema(
  {
    provider: { type: String, enum: SOCIAL_PROVIDERS, required: true },
    platform: { type: String, enum: SOCIAL_PLATFORMS, required: true },
    external_id: { type: String, required: true },
    name: { type: String, default: '' },
    handle: { type: String, default: '' },
    avatar_url: { type: String, default: '' },
    profile_url: { type: String, default: '' },
    followers: { type: Number, default: 0 },
    // What the profile says about itself, on networks that give it (Instagram); null counts were never given.
    bio: { type: String, default: '' },
    website: { type: String, default: '' },
    following: { type: Number, default: null },
    media_count: { type: Number, default: null },
    access_token: { type: String, default: '', select: false },
    refresh_token: { type: String, default: '', select: false },
    token_expires_at: { type: Date, default: null },
    scopes: { type: [String], default: [] },
    meta: { type: Schema.Types.Mixed, default: {} },
    status: { type: String, enum: SOCIAL_ACCOUNT_STATUSES, default: 'CONNECTED', index: true },
    last_error: { type: String, default: '' },
    last_synced_at: { type: Date, default: null, index: true },
    connected_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    // The app (environment entry) the account was connected through. Its
    // tokens only work with that app's keys, so every later call uses it.
    // null: connected before apps could be chosen — the category's default.
    env_entry_id: { type: Schema.Types.ObjectId, ref: 'EnvEntry', default: null },
    // Who answers for the account: the owner gets the expiry reminders and is
    // the one expected to reconnect; the team are the others who look after it.
    owner_user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    team_user_ids: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
    // The daily health check: a light read of the profile, and what it said.
    // `health_ok` is null until the first check has run.
    health_checked_at: { type: Date, default: null },
    health_ok: { type: Boolean, default: null },
    health_message: { type: String, default: '' },
    // When the owner was last emailed about this account's token, so a
    // check that runs twice in a day does not send two reminders.
    alerted_at: { type: Date, default: null },
    // Direct messages: the sync cursor (conversations updated after it are
    // read on the next pass) and why the last DM read or the Page's webhook
    // subscription failed, if one did.
    dm_synced_at: { type: Date, default: null },
    dm_error: { type: String, default: '' },
    webhook_error: { type: String, default: '' },
    /** When Meta last accepted the Page's `subscribed_apps` call (an Instagram account carries its linked Page's), and for which fields. */
    webhook_subscribed_at: { type: Date, default: null },
    webhook_fields: { type: [String], default: [] },
  },
  { timestamps }
);
// Reconnecting the same Page updates it rather than adding a second copy.
accountSchema.index({ platform: 1, external_id: 1 }, { unique: true });

/** A day's follower count per account — what the growth line is drawn from. */
const snapshotSchema = new Schema(
  {
    account_id: { type: String, required: true },
    day: { type: String, required: true },
    followers: { type: Number, required: true },
  },
  { timestamps }
);
snapshotSchema.index({ account_id: 1, day: 1 }, { unique: true });

/**
 * A post's latest numbers, overwritten on every sync. `account_id` is the
 * account's id as a string so the table engine's `eq` filter can match it.
 */
const postSchema = new Schema(
  {
    account_id: { type: String, required: true, index: true },
    platform: { type: String, enum: SOCIAL_PLATFORMS, required: true },
    external_id: { type: String, required: true },
    text: { type: String, default: '' },
    media_url: { type: String, default: '' },
    permalink: { type: String, default: '' },
    published_at: { type: Date, required: true, index: true },
    likes: { type: Number, default: 0 },
    comments: { type: Number, default: 0 },
    shares: { type: Number, default: 0 },
    views: { type: Number, default: null },
    engagement: { type: Number, default: 0 },
    // The AI's read of the post, written only when a marketer asks for it; a
    // sync `$set`s the fetched fields and leaves this alone.
    ai_analysis: {
      type: new Schema(
        {
          score: { type: Number, default: 0 },
          summary: { type: String, default: '' },
          strengths: { type: [String], default: [] },
          improvements: { type: [String], default: [] },
          next_idea: { type: String, default: '' },
          analyzed_at: { type: Date, default: null },
        },
        { _id: false }
      ),
      default: null,
    },
  },
  { timestamps }
);
postSchema.index({ account_id: 1, external_id: 1 }, { unique: true });
// The analytics windows and the calendar read by publish time across accounts.
postSchema.index({ account_id: 1, published_at: -1 });

/** One answer sent from the Inbox — kept whether the network took it or refused it. */
const replySchema = new Schema(
  {
    at: { type: Date, default: Date.now },
    by_user_id: { type: String, default: '' },
    by_name: { type: String, default: '' },
    text: { type: String, default: '' },
    external_id: { type: String, default: '' },
    ok: { type: Boolean, default: false },
    error: { type: String, default: '' },
  },
  { _id: false }
);

/** What the automation did with a comment, or why it left it alone (social.comment.automation.ts); null until it looked. */
const commentAutomationSchema = new Schema(
  {
    action: { type: String, enum: SOCIAL_COMMENT_ACTIONS, required: true },
    state: { type: String, enum: SOCIAL_COMMENT_AUTOMATION_STATES, required: true },
    reason: { type: String, enum: SOCIAL_COMMENT_AUTOMATION_REASONS, required: true },
    /** The reply it wrote; '' for a delete, or before it is written. */
    text: { type: String, default: '' },
    error: { type: String, default: '' },
    /** The run waiting in Approvals; '' when none does. */
    run_id: { type: String, default: '' },
    decided_at: { type: Date, required: true },
    /** When a scheduled action goes. */
    due_at: { type: Date, default: null },
    /** When it was picked up, so one a crash cut short is not left RUNNING. */
    started_at: { type: Date, default: null },
    finished_at: { type: Date, default: null },
  },
  { _id: false }
);

/**
 * A comment, with the AI's read of it and whether a marketer has dealt with it.
 * The AI fields are written once, when the comment is analysed — a later sync
 * updates the text and likes and leaves the verdict alone.
 */
const commentSchema = new Schema(
  {
    account_id: { type: String, required: true, index: true },
    post_id: { type: String, required: true, index: true },
    platform: { type: String, enum: SOCIAL_PLATFORMS, required: true },
    external_id: { type: String, required: true },
    author_name: { type: String, default: '' },
    author_handle: { type: String, default: '' },
    /** The commenter's id on the network, kept from webhooks so an opt-out can be honoured; '' on comments read before it was. */
    author_id: { type: String, default: '' },
    text: { type: String, default: '' },
    permalink: { type: String, default: '' },
    published_at: { type: Date, required: true, index: true },
    likes: { type: Number, default: 0 },
    ai_status: { type: String, enum: SOCIAL_AI_STATUSES, default: 'PENDING', index: true },
    ai_sentiment: { type: String, enum: [...SOCIAL_SENTIMENTS, null], default: null },
    ai_categories: { type: [String], default: [] },
    ai_severity: { type: String, enum: [...SOCIAL_SEVERITIES, null], default: null },
    ai_reason: { type: String, default: '' },
    ai_analyzed_at: { type: Date, default: null },
    review_status: { type: String, enum: SOCIAL_REVIEW_STATUSES, default: 'OPEN', index: true },
    reviewed_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewed_at: { type: Date, default: null },
    // The Inbox: where the comment stands, who is on it, and what was said back.
    status: { type: String, enum: SOCIAL_INBOX_STATUSES, default: 'OPEN', index: true },
    assigned_user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    replies: { type: [replySchema], default: [] },
    last_activity_at: { type: Date, default: null },
    // Set while a reply is being sent, so a double press cannot post it twice.
    reply_lock_at: { type: Date, default: null },
    // Meta allows one private reply (a DM to the commenter) per comment: when it went, or was claimed.
    private_reply_at: { type: Date, default: null },
    // Taken down on the network: when, how the network does it, and by whom. Our copy stays as the record.
    removed_at: { type: Date, default: null },
    removed_how: { type: String, enum: [...SOCIAL_COMMENT_REMOVALS, null], default: null },
    removed_by_user_id: { type: String, default: '' },
    removed_by_name: { type: String, default: '' },
    automation: { type: commentAutomationSchema, default: null },
  },
  { timestamps }
);
commentSchema.index({ account_id: 1, external_id: 1 }, { unique: true });
// The bell reads what people wrote lately, on whichever account (alerts/alert.sources.ts).
commentSchema.index({ created_at: -1 });
// The automation's own clock: what is due, and how much an account did in the last day.
commentSchema.index({ 'automation.state': 1, 'automation.due_at': 1 }, { partialFilterExpression: { 'automation.state': { $exists: true } } });
commentSchema.index({ account_id: 1, 'automation.decided_at': -1 }, { partialFilterExpression: { 'automation.decided_at': { $exists: true } } });

export type SocialAccountDoc = InferSchemaType<typeof accountSchema> & { _id: any };
export type SocialPostDoc = InferSchemaType<typeof postSchema> & { _id: any };
export type SocialCommentDoc = InferSchemaType<typeof commentSchema> & { _id: any };

export const SocialAccountModel = model('SocialAccount', accountSchema);
export const SocialAccountSnapshotModel = model('SocialAccountSnapshot', snapshotSchema);
export const SocialPostModel = model('SocialPost', postSchema);
export const SocialCommentModel = model('SocialComment', commentSchema);
