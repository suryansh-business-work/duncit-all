import { z } from 'zod';
import { GSTIN } from '@duncit/regex';

import type { Translate } from './translate';

/**
 * Duncit's own GST registration (Finance → Default Deductions → GST): whether
 * Duncit is GST-registered, its GSTIN and the GST percent charged on tickets.
 *
 * The rules are the server's (`gstRegistration.ts`): turning registration on
 * needs a valid 15-character GSTIN, a GSTIN typed while it is off must still be
 * valid, and the percent runs from 0 to {@link GST_REGISTRATION_PCT_MAX}. The
 * GSTIN is compared upper-cased, as the server stores it. The percent arrives
 * from a text field, so it is coerced.
 */

/** The highest GST percent Finance may set — the server's own bound. */
export const GST_REGISTRATION_PCT_MAX = 50;

export interface GstRegistrationValues {
  registered: boolean;
  gstin: string;
  gst_pct: number | string;
}

export function makeGstRegistrationSchema(t: Translate) {
  const pctMessage = t('finance.gstRegistration.rateInvalid', { vars: { max: GST_REGISTRATION_PCT_MAX } });
  return z
    .object({
      registered: z.boolean(),
      gstin: z
        .string()
        .trim()
        .transform((value) => value.toUpperCase()),
      gst_pct: z.coerce.number({ error: pctMessage }).min(0, pctMessage).max(GST_REGISTRATION_PCT_MAX, pctMessage),
    })
    .superRefine((values, ctx) => {
      if (values.registered && !values.gstin) {
        ctx.addIssue({ code: 'custom', path: ['gstin'], message: t('finance.gstRegistration.gstinRequired') });
      } else if (values.gstin && !GSTIN.test(values.gstin)) {
        ctx.addIssue({ code: 'custom', path: ['gstin'], message: t('finance.gstRegistration.gstinInvalid') });
      }
    });
}

export type GstRegistrationOutput = z.infer<ReturnType<typeof makeGstRegistrationSchema>>;
