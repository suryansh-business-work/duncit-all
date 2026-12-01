import { z } from 'zod';
import type { useTranslation } from '@duncit/shell';
import { CONTEXT_SOURCE_KEYS, type ContextSourceKey } from '../../pages/ask-duncit/shared/accessTypes';

type Translate = ReturnType<typeof useTranslation>['t'];

/** Where the assistant's context comes from. Limits mirror the server's (askDuncitSettings.service contextInput). */
export const buildAskDuncitContextSourcesSchema = (t: Translate) => {
  const int = (min: number, max: number) =>
    z.coerce.number().int(t('ai.askDuncit.validation.whole')).min(min, t('ai.askDuncit.validation.min', { vars: { min } })).max(max, t('ai.askDuncit.validation.max', { vars: { max } }));
  const switches = Object.fromEntries(CONTEXT_SOURCE_KEYS.map((key) => [key, z.boolean()])) as Record<ContextSourceKey, z.ZodBoolean>;
  return z.object({ ...switches, likely_tool_count: int(0, 12), knowledge_passages: int(0, 10), max_context_chars: int(2000, 40_000) });
};

export type AskDuncitContextSourcesValues = z.infer<ReturnType<typeof buildAskDuncitContextSourcesSchema>>;

export interface AskDuncitContextSourcesFormProps {
  initialValues: AskDuncitContextSourcesValues;
  submitting: boolean;
  onSubmit: (values: AskDuncitContextSourcesValues) => Promise<void>;
}
