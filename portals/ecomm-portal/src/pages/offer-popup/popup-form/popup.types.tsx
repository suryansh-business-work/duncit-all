import { z } from 'zod';
import { numberText, toNumber } from '../../../lib/format';
import { makeRules } from '../../../lib/rules';
import type { Translate } from '../../../lib/translate';
import type { OfferPopup } from '../../../queries/offer-popup';

const DELAY = { min: 20, max: 600 };

/** Mirrors the server's `StoreOfferPopupInput`; the server also checks that the code works today. */
export const makePopupSchema = (t: Translate) => {
  const r = makeRules(t);
  return z
    .object({
      enabled: z.boolean(),
      coupon_code: r.optionalText(30),
      delay_seconds: r
        .whole()
        .refine((value) => Number(value) >= DELAY.min && Number(value) <= DELAY.max, t('ecommPortal.offerPopup.delayRange', { vars: DELAY })),
      body: r.optionalText(160),
      gift_label: r.optionalText(80),
      gift_url: r.optionalHttpsUrl(),
      whatsapp_text: r.requiredText(160),
      email_text: r.requiredText(160),
    })
    .superRefine((values, ctx) => {
      if (values.enabled && !values.coupon_code) {
        ctx.addIssue({ code: 'custom', path: ['coupon_code'], message: t('ecommPortal.offerPopup.codeRequired') });
      }
    });
};

export type PopupValues = z.infer<ReturnType<typeof makePopupSchema>>;

export const toPopupValues = (popup: OfferPopup): PopupValues => ({
  enabled: popup.enabled,
  coupon_code: popup.coupon_code,
  delay_seconds: numberText(popup.delay_seconds),
  body: popup.body,
  gift_label: popup.gift_label,
  gift_url: popup.gift_url,
  whatsapp_text: popup.whatsapp_text,
  email_text: popup.email_text,
});

export const toPopupInput = (values: PopupValues) => ({
  ...values,
  coupon_code: values.coupon_code.toUpperCase(),
  delay_seconds: toNumber(values.delay_seconds),
});
