import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import type { Decision } from '../../../lib/types';

/** The server's own bounds (decisions.service). */
export const REVIEW_LIMITS = { better: 500, lesson: 1000 } as const;

export const buildReviewSchema = (t: Translate) => {
  const upTo = (max: number) => z.string().trim().max(max, t('workflows.decisions.tooLong', { vars: { max } }));
  return z
    .object({ verdict: z.enum(['CORRECT', 'WRONG']), better_choice: upTo(REVIEW_LIMITS.better), lesson: upTo(REVIEW_LIMITS.lesson), everywhere: z.boolean() })
    .refine((values) => values.verdict === 'CORRECT' || Boolean(values.better_choice || values.lesson), { path: ['lesson'], message: t('workflows.decisions.sayWhat') });
};

export interface ReviewValues {
  verdict: 'CORRECT' | 'WRONG';
  better_choice: string;
  lesson: string;
  everywhere: boolean;
}

export const reviewValues = (decision: Decision): ReviewValues => ({
  verdict: decision.verdict === 'WRONG' ? 'WRONG' : 'CORRECT',
  better_choice: decision.better_choice,
  lesson: decision.lesson,
  everywhere: false,
});

export interface ReviewFormProps {
  decision: Decision;
  busy: boolean;
  onSubmit: (values: ReviewValues) => Promise<void>;
}
