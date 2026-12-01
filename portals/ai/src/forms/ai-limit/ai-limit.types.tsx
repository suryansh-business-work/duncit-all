import { z } from 'zod';
import type { useTranslation } from '@duncit/shell';
import type { Allowance } from '../../pages/limits/queries';
import type { LimitValues } from '../../pages/limits/shared/useLimitActions';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The server's own bounds (aiLimits.types LIMIT_BOUNDS), so the form refuses exactly what the API would. */
export const AI_LIMIT_BOUNDS = { maxUsd: 100_000, maxTokens: 10_000_000_000, maxNote: 300 } as const;

/** An amount typed in a box: empty means "follow the default". */
const amount = (t: Translate, rule: { min: number; max: number; whole: boolean }) =>
  z
    .string()
    .trim()
    .refine((value) => value === '' || Number.isFinite(Number(value)), t('ai.limits.validation.number'))
    .refine((value) => !(Number(value) < rule.min && value !== ''), t('ai.limits.validation.min', { vars: { min: rule.min } }))
    .refine((value) => !(Number(value) > rule.max), t('ai.limits.validation.max', { vars: { max: rule.max } }))
    .refine((value) => !rule.whole || value === '' || !Number.isFinite(Number(value)) || Number.isInteger(Number(value)), t('ai.limits.validation.whole'));

export const buildAiLimitSchema = (t: Translate) =>
  z.object({
    mode: z.enum(['DEFAULT', 'CUSTOM', 'UNLIMITED']),
    limit_usd: amount(t, { min: 0, max: AI_LIMIT_BOUNDS.maxUsd, whole: false }),
    limit_tokens: amount(t, { min: 1, max: AI_LIMIT_BOUNDS.maxTokens, whole: true }),
    note: z.string().trim().max(AI_LIMIT_BOUNDS.maxNote, t('ai.limits.validation.noteMax', { vars: { max: AI_LIMIT_BOUNDS.maxNote } })),
  });

export type AiLimitFormValues = z.infer<ReturnType<typeof buildAiLimitSchema>>;

const text = (value: number | null): string => (value === null ? '' : String(value));

const modeOf = (row: Allowance): AiLimitFormValues['mode'] => {
  if (!row.custom) return 'DEFAULT';
  return row.limit_usd === null && row.limit_tokens === null ? 'UNLIMITED' : 'CUSTOM';
};

/** The form as the allowance stands; this period's extra is not part of the limit itself. */
export const aiLimitInitial = (row: Allowance): AiLimitFormValues => ({
  mode: modeOf(row),
  limit_usd: row.limit_usd === null ? '' : String(Math.round((row.limit_usd - row.bonus_usd) * 1e6) / 1e6),
  limit_tokens: text(row.limit_tokens),
  note: row.note,
});

const numberOrNull = (value: string): number | null => (value === '' ? null : Number(value));

/** The form's values as the API takes them. */
export const toLimitValues = (values: AiLimitFormValues): LimitValues => {
  const custom = values.mode === 'CUSTOM';
  return {
    unlimited: values.mode === 'UNLIMITED',
    limit_usd: custom ? numberOrNull(values.limit_usd) : null,
    limit_tokens: custom ? numberOrNull(values.limit_tokens) : null,
    note: values.note,
  };
};

export interface AiLimitFormProps {
  formId: string;
  row: Allowance;
  onSubmit: (values: LimitValues) => Promise<void>;
}
