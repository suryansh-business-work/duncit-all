import { z } from 'zod';
import type { useTranslation } from '@duncit/shell';
import type { LimitRequest } from '../../pages/limits/queries';
import { AI_LIMIT_BOUNDS } from '../ai-limit';
import { requiredUsd } from '../ai-limit-extra';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The answer to a request: what to give and for how long, or why not. */
export const buildAiLimitDecisionSchema = (t: Translate) => {
  const note = z.string().trim().max(AI_LIMIT_BOUNDS.maxNote, t('ai.limits.validation.noteMax', { vars: { max: AI_LIMIT_BOUNDS.maxNote } }));
  return z.discriminatedUnion('answer', [
    z.object({ answer: z.literal('APPROVE'), amount: requiredUsd(t), mode: z.enum(['THIS_PERIOD', 'ALWAYS']), note }),
    z.object({ answer: z.literal('DECLINE'), amount: z.string(), mode: z.enum(['THIS_PERIOD', 'ALWAYS']), note: note.min(1, t('ai.limits.validation.declineNote')) }),
  ]);
};

export interface AiLimitDecisionValues {
  answer: 'APPROVE' | 'DECLINE';
  amount: string;
  mode: 'THIS_PERIOD' | 'ALWAYS';
  note: string;
}

/** Approving what was asked for, for this period, is the usual answer. */
export const aiLimitDecisionInitial = (request: Pick<LimitRequest, 'requested_usd'>): AiLimitDecisionValues => ({
  answer: 'APPROVE',
  amount: String(request.requested_usd),
  mode: 'THIS_PERIOD',
  note: '',
});

export interface DecisionInput {
  approve: boolean;
  amount_usd: number | null;
  mode: 'THIS_PERIOD' | 'ALWAYS' | null;
  note: string;
}

/** The form's values as the API takes them. */
export const toDecisionInput = (values: AiLimitDecisionValues): DecisionInput => {
  const approve = values.answer === 'APPROVE';
  return { approve, amount_usd: approve ? Number(values.amount) : null, mode: approve ? values.mode : null, note: values.note };
};

export interface AiLimitDecisionFormProps {
  formId: string;
  request: LimitRequest;
  onSubmit: (input: DecisionInput) => Promise<void>;
}
