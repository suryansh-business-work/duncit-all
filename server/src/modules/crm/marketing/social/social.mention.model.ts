import { Schema, model, type InferSchemaType } from 'mongoose';
import { SOCIAL_PLATFORMS } from './social.types';

/**
 * Someone @mentioning one of our accounts in their own post's caption or in a
 * comment, as Instagram's mentions webhook reports it. One row per mention:
 * a retried delivery finds the row already there. What they wrote is read
 * back when the mention comes in; when that read fails the row keeps the ids
 * and the reason, so the mention is never lost.
 */
const mentionSchema = new Schema(
  {
    account_id: { type: String, required: true },
    platform: { type: String, enum: SOCIAL_PLATFORMS, required: true },
    /** The mentioning post's id on the network. */
    media_id: { type: String, required: true },
    /** The mentioning comment's id; '' for a caption mention. */
    comment_id: { type: String, default: '' },
    username: { type: String, default: '' },
    text: { type: String, default: '' },
    permalink: { type: String, default: '' },
    media_type: { type: String, default: '' },
    /** When the webhook said it happened. */
    mentioned_at: { type: Date, required: true },
    /** Why what they wrote could not be read; '' when it was. */
    read_error: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

mentionSchema.index({ account_id: 1, media_id: 1, comment_id: 1 }, { unique: true });
mentionSchema.index({ mentioned_at: -1 });

export type SocialMentionDoc = InferSchemaType<typeof mentionSchema>;
export const SocialMentionModel = model('SocialMention', mentionSchema, 'social_mentions');
