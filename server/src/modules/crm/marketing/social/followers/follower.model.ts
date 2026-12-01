import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { SOCIAL_PLATFORMS } from '../social.types';
import {
  FOLLOWER_MESSAGE_STATUSES,
  FOLLOWER_MESSAGE_WAYS,
  FOLLOWER_READ_STATUSES,
  FOLLOWER_SKIPS,
  FOLLOWER_SOURCES,
  FOLLOWER_STATES,
} from './follower.types';

const timestamps = { createdAt: 'created_at', updatedAt: 'updated_at' } as const;

/**
 * One person who follows (or followed) one connected account. Found by the
 * network's id or, when a file gave only that, by username; the two are the
 * same row once both are known.
 */
const followerSchema = new Schema(
  {
    account_id: { type: String, required: true },
    platform: { type: String, enum: SOCIAL_PLATFORMS, required: true },
    external_id: { type: String, default: '' },
    username: { type: String, default: '' },
    /** The username as it is matched on (usernameKey). */
    username_key: { type: String, default: '' },
    name: { type: String, default: '' },
    avatar_url: { type: String, default: '' },
    followers_count: { type: Number, default: null },
    verified: { type: Boolean, default: false },
    receives_dm: { type: Boolean, default: null },
    state: { type: String, enum: FOLLOWER_STATES, required: true },
    sources: { type: [{ type: String, enum: FOLLOWER_SOURCES }], default: [] },
    /** When they followed, where the network says. */
    followed_at: { type: Date, default: null },
    /** When they were first on this list, last on it, and noticed to be gone from it. */
    first_seen_at: { type: Date, required: true },
    last_seen_at: { type: Date, required: true },
    left_at: { type: Date, default: null },
    /** When the network was last asked whether somebody who wrote to us follows. */
    checked_at: { type: Date, default: null },
    /** Set by a person here: nothing is sent to them from Followers. */
    do_not_message: { type: Boolean, default: false },
    do_not_message_by: { type: String, default: '' },
    last_messaged_at: { type: Date, default: null },
    messages_sent: { type: Number, default: 0 },
  },
  { timestamps }
);
followerSchema.index({ account_id: 1, external_id: 1 }, { unique: true, partialFilterExpression: { external_id: { $type: 'string', $gt: '' } } });
followerSchema.index({ account_id: 1, username_key: 1 }, { unique: true, partialFilterExpression: { username_key: { $type: 'string', $gt: '' } } });
followerSchema.index({ platform: 1, state: 1, first_seen_at: -1 });
followerSchema.index({ account_id: 1, state: 1, first_seen_at: -1 });

/** One message to one follower, sent from here or by hand: the Messages log, and the queue of a send to several people. */
const followerMessageSchema = new Schema(
  {
    /** The send to several people it belongs to; '' for a message of its own. */
    batch_id: { type: String, default: '' },
    follower_id: { type: String, required: true },
    account_id: { type: String, required: true },
    platform: { type: String, enum: SOCIAL_PLATFORMS, required: true },
    /** Who they were then: the log outlives the follower and the account. */
    account_name: { type: String, default: '' },
    username: { type: String, default: '' },
    name: { type: String, default: '' },
    text: { type: String, required: true },
    way: { type: String, enum: FOLLOWER_MESSAGE_WAYS, required: true },
    status: { type: String, enum: FOLLOWER_MESSAGE_STATUSES, required: true },
    reason: { type: String, enum: [...FOLLOWER_SKIPS, null], default: null },
    /** What the network said when it refused. */
    error: { type: String, default: '' },
    conversation_id: { type: String, default: '' },
    by_user_id: { type: String, required: true },
    by_name: { type: String, default: '' },
    due_at: { type: Date, required: true },
    started_at: { type: Date, default: null },
    finished_at: { type: Date, default: null },
  },
  { timestamps }
);
followerMessageSchema.index({ status: 1, due_at: 1 });
// One message waiting a person, however often Send is pressed.
followerMessageSchema.index({ follower_id: 1 }, { name: 'one_waiting_message', unique: true, partialFilterExpression: { status: 'QUEUED' } });
followerMessageSchema.index({ account_id: 1, started_at: -1 });
followerMessageSchema.index({ follower_id: 1, finished_at: -1 });
followerMessageSchema.index({ batch_id: 1, status: 1 });
followerMessageSchema.index({ created_at: -1 });

/** One reading of an account's followers, or one file of them: the List updates log. */
const followerReadSchema = new Schema(
  {
    account_id: { type: String, required: true },
    platform: { type: String, enum: SOCIAL_PLATFORMS, required: true },
    account_name: { type: String, default: '' },
    source: { type: String, enum: FOLLOWER_SOURCES, required: true },
    status: { type: String, enum: FOLLOWER_READ_STATUSES, required: true },
    /** On the list, new on it, back on it, gone from it, and what could not be used. */
    found: { type: Number, default: 0 },
    added: { type: Number, default: 0 },
    returned: { type: Number, default: 0 },
    left: { type: Number, default: 0 },
    skipped: { type: Number, default: 0 },
    error: { type: String, default: '' },
    file_name: { type: String, default: '' },
    /** Who asked for it; '' for the scheduled one. */
    by_user_id: { type: String, default: '' },
    by_name: { type: String, default: '' },
    started_at: { type: Date, required: true },
    finished_at: { type: Date, default: null },
  },
  { timestamps }
);
// One reading of an account at a time, whoever starts it.
followerReadSchema.index({ account_id: 1 }, { name: 'one_running_read', unique: true, partialFilterExpression: { status: 'RUNNING' } });
followerReadSchema.index({ account_id: 1, started_at: -1 });
followerReadSchema.index({ started_at: -1 });

export type SocialFollowerDoc = InferSchemaType<typeof followerSchema> & { _id: Types.ObjectId };
export type SocialFollowerMessageDoc = InferSchemaType<typeof followerMessageSchema> & { _id: Types.ObjectId };
export type SocialFollowerReadDoc = InferSchemaType<typeof followerReadSchema> & { _id: Types.ObjectId };

export const SocialFollowerModel = model('SocialFollower', followerSchema, 'social_followers');
export const SocialFollowerMessageModel = model('SocialFollowerMessage', followerMessageSchema, 'social_follower_messages');
export const SocialFollowerReadModel = model('SocialFollowerRead', followerReadSchema, 'social_follower_reads');
