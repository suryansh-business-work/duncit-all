import { z } from 'zod';
import type { useTranslation } from '@duncit/shell';
import type { ExtraValues } from '../../pages/limits/shared/useLimitActions';
import { AI_LIMIT_BOUNDS } from '../ai-limit';

type Translate = ReturnType<typeof useTranslation>['t'];

const MIN_USD = 0.01;

/** A dollar amount that must be given. Shared with the request answer. */
export const requiredUsd = (t: Translate) =>
  z
    .string()
    .trim()
    .min(1, t('ai.limits.validation.required'))
    .refine((value) => Number.isFinite(Number(value)), t('ai.limits.validation.number'))
    .refine((value) => !(Number(value) < MIN_USD), t('ai.limits.validation.min', { vars: { min: MIN_USD } }))
    .refine((value) => !(Number(value) > AI_LIMIT_BOUNDS.maxUsd), t('ai.limits.validation.max', { vars: { max: AI_LIMIT_BOUNDS.maxUsd } }));

export const buildAiLimitExtraSchema = (t: Translate) =>
  z.object({
    amount: requiredUsd(t),
    note: z.string().trim().max(AI_LIMIT_BOUNDS.maxNote, t('ai.limits.validation.noteMax', { vars: { max: AI_LIMIT_BOUNDS.maxNote } })),
  });

export type AiLimitExtraValues = z.infer<ReturnType<typeof buildAiLimitExtraSchema>>;

export const aiLimitExtraDefaults: AiLimitExtraValues = { amount: '5', note: '' };

export interface AiLimitExtraFormProps {
  formId: string;
  onSubmit: (values: ExtraValues) => Promise<void>;
}
