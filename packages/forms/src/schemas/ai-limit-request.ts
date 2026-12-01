import { z } from 'zod';
import { AI_REQUEST_BOUNDS } from '@duncit/utils';

import type { Translate } from './translate';

/**
 * Asking the admins for more AI usage — mWeb, the native app, the CRM app and
 * every portal ask the same two things: how much more, and what for. The bounds
 * are the server's own; every refusal is an `aiLimits.request.*` key all four
 * ship.
 */
export function makeAiLimitRequestSchema(t: Translate) {
  const { minUsd, maxUsd, reasonMin, reasonMax } = AI_REQUEST_BOUNDS;
  return z.object({
    amount: z
      .string()
      .trim()
      .min(1, t('aiLimits.request.amountRequired'))
      .refine((value) => Number.isFinite(Number(value)), t('aiLimits.request.amountNumber'))
      .refine((value) => !(Number(value) < minUsd), t('aiLimits.request.amountMin', { vars: { min: String(minUsd) } }))
      .refine((value) => !(Number(value) > maxUsd), t('aiLimits.request.amountMax', { vars: { max: String(maxUsd) } })),
    reason: z
      .string()
      .trim()
      .min(reasonMin, t('aiLimits.request.reasonMin', { vars: { min: String(reasonMin) } }))
      .max(reasonMax, t('aiLimits.request.reasonMax', { vars: { max: String(reasonMax) } })),
  });
}

export type AiLimitRequestValues = z.infer<ReturnType<typeof makeAiLimitRequestSchema>>;

/** Five dollars is the usual allowance, so it is the usual ask. */
export const aiLimitRequestDefaults: AiLimitRequestValues = { amount: '5', reason: '' };

/** The form's values as the API takes them. */
export const toAiLimitRequestInput = (values: AiLimitRequestValues): { amount_usd: number; reason: string } => ({
  amount_usd: Number(values.amount),
  reason: values.reason.trim(),
});
