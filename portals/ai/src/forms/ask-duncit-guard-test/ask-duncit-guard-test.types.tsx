import { z } from 'zod';
import type { useTranslation } from '@duncit/shell';

type Translate = ReturnType<typeof useTranslation>['t'];

/** A message to try against the prompt-injection settings — as long as a person may send at most. */
export const buildAskDuncitGuardTestSchema = (t: Translate) =>
  z.object({
    text: z.string().trim().min(1, t('ai.askDuncit.validation.messageRequired')).max(8000, t('ai.askDuncit.validation.max', { vars: { max: 8000 } })),
  });

export type AskDuncitGuardTestValues = z.infer<ReturnType<typeof buildAskDuncitGuardTestSchema>>;

export interface AskDuncitGuardTestFormProps {
  checking: boolean;
  onSubmit: (values: AskDuncitGuardTestValues) => Promise<void>;
}
