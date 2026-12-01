import { z } from 'zod';
import type { Translate } from '@duncit/shell';

/** The server's own bounds for a request to AI. */
export const REQUEST_LIMITS = { min: 10, max: 6000 } as const;

export const buildRequestSchema = (t: Translate) =>
  z.object({
    request: z
      .string()
      .trim()
      .min(REQUEST_LIMITS.min, t('workflows.create.aiShort', { vars: { min: REQUEST_LIMITS.min } }))
      .max(REQUEST_LIMITS.max, t('workflows.create.aiLong', { vars: { max: REQUEST_LIMITS.max } })),
  });

export type RequestValues = z.infer<ReturnType<typeof buildRequestSchema>>;

export interface RequestFormProps {
  formId: string;
  onSubmit: (values: RequestValues) => Promise<void>;
}
