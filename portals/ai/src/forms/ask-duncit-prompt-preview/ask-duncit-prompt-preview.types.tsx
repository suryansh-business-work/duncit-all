import { z } from 'zod';
import type { useTranslation } from '@duncit/shell';
import { ROLE_KEYS } from '../../pages/ask-duncit/shared/types';

type Translate = ReturnType<typeof useTranslation>['t'];

/** Whose prompt to show, and for what question. */
export const buildAskDuncitPromptPreviewSchema = (t: Translate) =>
  z.object({
    role: z.enum(ROLE_KEYS),
    question: z.string().trim().max(500, t('ai.askDuncit.validation.max', { vars: { max: 500 } })),
    entity_type: z.string(),
  });

export type AskDuncitPromptPreviewValues = z.infer<ReturnType<typeof buildAskDuncitPromptPreviewSchema>>;

export const askDuncitPromptPreviewDefaults: AskDuncitPromptPreviewValues = { role: 'MEMBER', question: '', entity_type: '' };

export interface AskDuncitPromptPreviewFormProps {
  loading: boolean;
  onSubmit: (values: AskDuncitPromptPreviewValues) => Promise<void>;
}
