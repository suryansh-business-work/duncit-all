import { z } from 'zod';
import { VENUE_FEEDBACK_CATEGORIES, VENUE_FEEDBACK_LIMITS } from '@duncit/utils';

import type { Translate } from './translate';

/**
 * A guest's Duncit feedback on a venue: one schema for mWeb's form and the
 * Duncit app's. The limits are the server's (VENUE_FEEDBACK_LIMITS), so the
 * form refuses exactly what the server would.
 */
export function makeVenueFeedbackSchema(t: Translate) {
  const { commentMax, tagsMax, starMin, starMax } = VENUE_FEEDBACK_LIMITS;
  const star = z.number().int().min(starMin).max(starMax);
  return z.object({
    experienceId: z.string().min(1, t('venueFeedback.form.pick')),
    overall: z.number().int().min(starMin, t('venueFeedback.form.overallRequired')).max(starMax, t('venueFeedback.form.overallRequired')),
    categories: z.partialRecord(z.enum(VENUE_FEEDBACK_CATEGORIES), star),
    comment: z.string().trim().max(commentMax, t('venueFeedback.form.commentTooLong', { vars: { max: String(commentMax) } })),
    tags: z.array(z.string()).max(tagsMax),
    // A consent, so it starts unticked and is never required.
    followUpConsent: z.boolean(),
  });
}

export type VenueFeedbackSchemaValues = z.infer<ReturnType<typeof makeVenueFeedbackSchema>>;
