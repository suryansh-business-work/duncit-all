import { z } from 'zod';
import type { useTranslation } from '@duncit/shell';
import type { Guard } from '../../pages/ask-duncit/shared/accessTypes';

type Translate = ReturnType<typeof useTranslation>['t'];

const PHRASE_MIN = 3;
const PHRASE_MAX = 120;
const PHRASES_MAX = 100;

/** One phrase per line, each once, blank lines dropped. */
export const splitLines = (value: string): string[] => [...new Set(value.split('\n').map((line) => line.trim()).filter(Boolean))];

/**
 * The prompt-injection settings. Limits mirror the server's
 * (askDuncitSettings.service guardInput); the always-on rules are not here
 * because nothing can switch them off.
 */
export const buildAskDuncitGuardSchema = (t: Translate) => {
  const int = (min: number, max: number) =>
    z.coerce.number().int(t('ai.askDuncit.validation.whole')).min(min, t('ai.askDuncit.validation.min', { vars: { min } })).max(max, t('ai.askDuncit.validation.max', { vars: { max } }));
  return z.object({
    strictness: z.enum(['STANDARD', 'STRICT']),
    flagged_content: z.enum(['FENCE', 'WITHHOLD']),
    block_escalation: z.boolean(),
    block_external_links: z.boolean(),
    blocked_phrases: z
      .string()
      .refine((value) => splitLines(value).length <= PHRASES_MAX, t('ai.askDuncit.validation.phraseCount'))
      .refine((value) => splitLines(value).every((line) => line.length >= PHRASE_MIN && line.length <= PHRASE_MAX), t('ai.askDuncit.validation.phraseLength')),
    auto_suspend: z.boolean(),
    suspend_after: int(2, 50),
    suspend_window_minutes: int(5, 1440),
    suspend_hours: int(1, 720),
  });
};

export type AskDuncitGuardValues = z.infer<ReturnType<typeof buildAskDuncitGuardSchema>>;

export const guardValues = (guard: Guard): AskDuncitGuardValues => ({ ...guard, blocked_phrases: guard.blocked_phrases.join('\n') });

export const guardInput = (values: AskDuncitGuardValues): Guard => ({ ...values, blocked_phrases: splitLines(values.blocked_phrases) });

export interface AskDuncitGuardFormProps {
  initialValues: AskDuncitGuardValues;
  disabled: boolean;
  submitting: boolean;
  onSubmit: (values: AskDuncitGuardValues) => Promise<void>;
}
