import { z } from 'zod';

import type { Translate } from '@/i18n/fallback';

/**
 * A call to a lead contact — the portal's compose window in call mode, whose
 * Start call stays off until there is a number. The same rule, worded; the
 * provider is optional (the server's default is used without one).
 */
export const makeContactCallSchema = (t: Translate) =>
  z.object({
    provider_id: z.string(),
    to: z.string().trim().min(1, t('crmApp.compose.numberRequired')),
  });

export type ContactCallValues = z.infer<ReturnType<typeof makeContactCallSchema>>;

export const contactCallDefaults = (to: string): ContactCallValues => ({ provider_id: '', to });
