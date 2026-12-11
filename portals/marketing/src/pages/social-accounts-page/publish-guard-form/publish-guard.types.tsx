import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import type { SocialPublishGuard, SocialPublishGuardInput } from '../publish-guard/publishGuard.queries';

/** The bounds of every limit; the server keeps the same ones (social.publishGuard.model.ts GUARD_LIMITS). */
export const GUARD_FORM_LIMITS = {
  daily_limit: { min: 1, max: 50 },
  min_interval_minutes: { min: 0, max: 1440 },
  duplicate_window_days: { min: 0, max: 90 },
  caption_similarity: { min: 50, max: 100 },
} as const;

export type PublishGuardFormValues = SocialPublishGuardInput;

const whole = (t: Translate, { min, max }: { min: number; max: number }) =>
  z.coerce
    .number()
    .int(t('marketing.socialSettings.wholeNumber'))
    .min(min, t('marketing.socialSettings.numberRange', { vars: { min, max } }))
    .max(max, t('marketing.socialSettings.numberRange', { vars: { min, max } }));

export const publishGuardSchema = (t: Translate) =>
  z.object({
    daily_limit: whole(t, GUARD_FORM_LIMITS.daily_limit),
    min_interval_minutes: whole(t, GUARD_FORM_LIMITS.min_interval_minutes),
    duplicate_window_days: whole(t, GUARD_FORM_LIMITS.duplicate_window_days),
    caption_similarity: whole(t, GUARD_FORM_LIMITS.caption_similarity),
  });

export const guardFormValues = (guard: SocialPublishGuard): PublishGuardFormValues => ({
  daily_limit: guard.daily_limit,
  min_interval_minutes: guard.min_interval_minutes,
  duplicate_window_days: guard.duplicate_window_days,
  caption_similarity: guard.caption_similarity,
});

export interface PublishGuardFormProps {
  guard: SocialPublishGuard;
  /** A manager may change the limits; anyone else reads them. */
  canEdit: boolean;
  onSubmit: (input: PublishGuardFormValues) => Promise<void> | void;
}
