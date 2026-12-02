import { z } from 'zod';
import { CRM_CALL_PROVIDERS } from '@duncit/utils';
import {
  aiCallDefaults as baseDefaults,
  makeAiCallSchema as makeBaseSchema,
} from '@duncit/forms/schemas';

import type { Translate } from '@/i18n/fallback';

/**
 * AI Call — the shared rule (@duncit/forms/schemas: a Static Content prompt is
 * required, the voice is optional) plus the carrier it calls through ('' = the
 * server's default) and the AI model the agent thinks with ('' = the default).
 */
export const makeAiCallSchema = (t: Translate) =>
  makeBaseSchema(t).extend({
    provider: z.union([z.literal(''), z.enum(CRM_CALL_PROVIDERS)]),
    ai_model: z.string().trim(),
  });

export type AiCallValues = z.infer<ReturnType<typeof makeAiCallSchema>>;

export const aiCallDefaults: AiCallValues = { ...baseDefaults, provider: '', ai_model: '' };
