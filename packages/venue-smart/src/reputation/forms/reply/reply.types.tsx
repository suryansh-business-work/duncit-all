import { z } from 'zod';
import type { ReputationT } from '../../copy';

/** The server's reply rule: at least 2 characters, at most 4000, trimmed. */
export const REPLY_MIN = 2;
export const REPLY_MAX = 4000;

/** An owner's reply to a Google review, saved for approval before it goes to Google. */
export const makeReplySchema = (t: ReputationT) =>
  z.object({
    text: z
      .string()
      .trim()
      .min(REPLY_MIN, t('venueReputation.reviews.replyRequired'))
      .max(REPLY_MAX, t('venueReputation.reviews.replyTooLong', { vars: { max: REPLY_MAX } })),
  });

export type ReplyValues = z.infer<ReturnType<typeof makeReplySchema>>;
