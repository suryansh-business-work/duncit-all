import { Schema, model, type InferSchemaType } from 'mongoose';

/**
 * The hashtags one Instagram account has searched, kept to honour Meta's
 * limit of 30 different hashtags per account in any 7 days. first_at starts a
 * hashtag's 7 days; searching it again inside them costs nothing, after them
 * it counts afresh. The hashtag's id is kept so a repeat skips the lookup.
 */
const hashtagSearchSchema = new Schema(
  {
    account_id: { type: String, required: true },
    /** Lower case, without the '#'. */
    hashtag: { type: String, required: true },
    hashtag_id: { type: String, required: true },
    /** When this hashtag's current 7 days began. */
    first_at: { type: Date, required: true },
    last_at: { type: Date, required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

hashtagSearchSchema.index({ account_id: 1, hashtag: 1 }, { unique: true });
hashtagSearchSchema.index({ account_id: 1, first_at: -1 });

export type SocialHashtagSearchDoc = InferSchemaType<typeof hashtagSearchSchema>;
export const SocialHashtagSearchModel = model('SocialHashtagSearch', hashtagSearchSchema, 'social_hashtag_searches');
