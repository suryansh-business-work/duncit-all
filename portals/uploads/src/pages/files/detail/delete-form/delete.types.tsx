import { z } from 'zod';
import type { Translate } from '../../../../lib/labels';

/** The bounds the reason is held to — long enough to mean something, short enough for the history line. */
export const DELETE_REASON_LIMITS = { min: 3, max: 500 } as const;

/** The delete dialog's one rule: a real reason, which the file's history keeps. */
export const makeDeleteSchema = (t: Translate) =>
  z.object({
    reason: z
      .string()
      .trim()
      .min(DELETE_REASON_LIMITS.min, t('uploads.delete.reasonRequired', { vars: { min: DELETE_REASON_LIMITS.min } }))
      .max(DELETE_REASON_LIMITS.max, t('uploads.delete.reasonTooLong', { vars: { max: DELETE_REASON_LIMITS.max } })),
  });

export type DeleteFormValues = z.input<ReturnType<typeof makeDeleteSchema>>;
export type DeleteFormOutput = z.output<ReturnType<typeof makeDeleteSchema>>;

export const deleteFormDefaults: DeleteFormValues = { reason: '' };
