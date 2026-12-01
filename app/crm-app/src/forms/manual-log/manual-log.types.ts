import { z } from 'zod';

import { normalizedRichHtml } from '@/components/rich-text';
import type { Translate } from '@/i18n/fallback';

/** The server's caps: a title is cut at 200 characters, a body over 100,000 (as HTML) is refused. */
export const MANUAL_LOG_TITLE_MAX = 200;
export const MANUAL_LOG_BODY_MAX = 100_000;

/**
 * A manual log on a lead — the portal's composer: an optional title and the
 * log itself (required), as the rich HTML both apps store. The teammates it
 * @mentions are in that HTML. The rules are the server's, said before saving
 * instead of after.
 */
export const makeManualLogSchema = (t: Translate) =>
  z.object({
    summary: z
      .string()
      .trim()
      .max(MANUAL_LOG_TITLE_MAX, t('crmApp.note.tooLong', { vars: { max: MANUAL_LOG_TITLE_MAX } })),
    body: z
      .string()
      .refine((html) => Boolean(normalizedRichHtml(html)), t('crmApp.manualLogs.bodyRequired'))
      .max(MANUAL_LOG_BODY_MAX, t('crmApp.manualLogs.tooLong')),
  });

export type ManualLogValues = z.infer<ReturnType<typeof makeManualLogSchema>>;

export const manualLogDefaults: ManualLogValues = { summary: '', body: '' };
