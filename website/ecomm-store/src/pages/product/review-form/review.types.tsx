import { z } from 'zod';

import { optionalRule } from '../../../lib/validation';

type Translate = (key: string) => string;

export const makeReviewSchema = (t: Translate, wordsRequired = false) =>
  z.object({
    rating: z.number().int().min(1, t('ecommStore.reviews.ratingRequired')).max(5),
    comment: optionalRule(t, wordsRequired ? 1000 : 2000).refine((words) => !wordsRequired || words.length > 0, t('ecommStore.reviews.wordsRequired')),
  });

export type ReviewValues = z.infer<ReturnType<typeof makeReviewSchema>>;
