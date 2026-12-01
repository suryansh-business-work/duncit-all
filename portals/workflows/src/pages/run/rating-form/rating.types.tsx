import { z } from 'zod';
import type { Translate } from '@duncit/shell';

export const RATING_COMMENT_MAX = 1000;

/** The server's own rule: 1 to 5 stars, and an optional word about it. */
export const buildRatingSchema = (t: Translate) =>
  z.object({
    stars: z.number().int().min(1, t('workflows.run.rate')).max(5),
    comment: z.string().trim().max(RATING_COMMENT_MAX, t('workflows.decisions.tooLong', { vars: { max: RATING_COMMENT_MAX } })),
  });

export type RatingValues = z.infer<ReturnType<typeof buildRatingSchema>>;

export interface RatingFormProps {
  initialStars: number;
  busy: boolean;
  onSubmit: (values: RatingValues) => Promise<void>;
}
