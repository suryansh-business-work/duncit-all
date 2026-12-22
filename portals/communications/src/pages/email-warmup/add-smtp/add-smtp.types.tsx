import { z } from 'zod';
import type { Translate } from '@duncit/forms/schemas';

/** Which Tech portal email sender joins the warm-up pool. */
export interface AddSmtpValues {
  provider_id: string;
}

export const ADD_SMTP_DEFAULTS: AddSmtpValues = { provider_id: '' };

export const makeAddSmtpSchema = (t: Translate) =>
  z.object({ provider_id: z.string().trim().min(1, t('emailWarmup.smtp.pickSender')) });
