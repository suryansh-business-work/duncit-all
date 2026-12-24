import { Schema, model, Types, type Document } from 'mongoose';

/**
 * One person's Ask AI conversation in one context: all their videos, one
 * portal's, or one video. Threads are private to their owner — what someone
 * asked is their own working note, and nothing here is shared or counted
 * against anybody else.
 *
 * Indexes (also in the schema below):
 *   { user_id, scope } unique — the thread of a person in a context, and "this person's chats"
 */

export interface IAskSource {
  tutorial_id: string;
  title: string;
  portal: string;
  start_sec: number;
  snippet: string;
  watched: boolean;
}

export interface IAskMessage {
  _id: Types.ObjectId;
  role: 'user' | 'assistant';
  content: string;
  sources: IAskSource[];
  follow_ups: string[];
  used_watched_only: boolean;
  created_at: Date;
}

export interface ILearningAiThread extends Document {
  user_id: Types.ObjectId;
  /** `all`, `portal:<key>` or `tutorial:<id>`. */
  scope: string;
  portal: string | null;
  tutorial_id: string | null;
  messages: IAskMessage[];
  created_at: Date;
  updated_at: Date;
}

const sourceSchema = new Schema<IAskSource>(
  {
    tutorial_id: { type: String, required: true },
    title: { type: String, default: '' },
    portal: { type: String, default: '' },
    start_sec: { type: Number, default: 0, min: 0 },
    snippet: { type: String, default: '' },
    watched: { type: Boolean, default: false },
  },
  { _id: false }
);

const messageSchema = new Schema<IAskMessage>(
  {
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true },
    sources: { type: [sourceSchema], default: [] },
    follow_ups: { type: [String], default: [] },
    used_watched_only: { type: Boolean, default: true },
    created_at: { type: Date, default: Date.now },
  },
  { _id: true }
);

const threadSchema = new Schema<ILearningAiThread>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    scope: { type: String, required: true },
    portal: { type: String, default: null },
    tutorial_id: { type: String, default: null },
    messages: { type: [messageSchema], default: [] },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
threadSchema.index({ user_id: 1, scope: 1 }, { unique: true });

export const LearningAiThreadModel = model<ILearningAiThread>('LearningAiThread', threadSchema);
