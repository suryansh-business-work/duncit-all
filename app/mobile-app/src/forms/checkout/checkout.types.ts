import { z } from 'zod';
import {
  DIAL_CODE,
  EMAIL,
  GSTIN,
  PERSON_NAME,
  PHONE_INTL,
  PINCODE_LOOSE,
  toDigits,
} from '@duncit/regex';

import { fallbackT, type Translate } from '@/i18n/fallback';

/**
 * Checkout contact + billing contract — RN twin of mWeb's checkout schemas.
 * Email is the ONLY mandatory contact field: the contact block is read-only
 * here (edited from the profile, typed here only when the account holds no
 * address), so requiring a profile phone would dead-end the payment. The billing address is mandatory unless the
 * buyer selects their saved main address. Payment-
 * method selection is handled by Razorpay's own sheet.
 *
 * The messages are copy, so they come from the shared catalogue (rule 38): the
 * form passes its live `t`, and the exports below resolve against the bundled
 * English for callers that parse the schema outside React.
 */
function makeCheckoutObject(t: Translate) {
  return z.object({
    full_name: z
      .string()
      .trim()
      .max(160, t('mweb.checkout.validation.nameMax'))
      // Empty is allowed — the contact block is read-only here — but a typed
      // name takes the same shape signup and Edit profile ask for.
      .refine((v) => v === '' || PERSON_NAME.test(v), t('mweb.checkout.validation.nameInvalid')),
    email: z
      .string()
      .trim()
      .min(1, t('mweb.auth.validation.emailRequired'))
      .refine((v) => EMAIL.test(v), t('mweb.auth.validation.emailInvalid'))
      .max(254),
    phone_extension: z
      .string()
      .trim()
      .refine((v) => !v || DIAL_CODE.test(v), t('mweb.checkout.validation.phoneCodeInvalid')),
    phone_number: z
      .string()
      .trim()
      .refine((v) => !v || PHONE_INTL.test(v), t('mweb.checkout.validation.phoneInvalid')),
    /** The courier's number, asked for only on an order that is shipped. */
    delivery_phone: z.string().trim().max(20, t('mweb.checkout.validation.phoneInvalid')),
    same_as_main: z.boolean(),
    line1: z.string().trim().max(200, t('mweb.checkout.validation.line1Max')),
    line2: z.string().trim().max(200, t('mweb.checkout.validation.line2Max')),
    landmark: z.string().trim().max(160, t('mweb.checkout.validation.landmarkMax')),
    city: z.string().trim().max(120, t('mweb.checkout.validation.cityMax')),
    state: z.string().trim().max(120, t('mweb.checkout.validation.stateMax')),
    pincode: z.string().trim().max(10, t('mweb.checkout.validation.pincodeMax')),
    country: z.string().trim().max(80, t('mweb.checkout.validation.countryMax')),
    billing_email: z.string().trim().max(254, t('mweb.checkout.validation.billingEmailMax')),
    has_gstin: z.boolean(),
    gstin: z.string().trim().max(15, t('mweb.checkout.validation.gstinMax')),
    save_as_main: z.boolean(),
    simulate_failure: z.boolean(),
  });
}

type CheckoutObjectValues = z.infer<ReturnType<typeof makeCheckoutObject>>;

/** Address parts required when the buyer is not reusing their saved main address. */
function addAddressIssues(values: CheckoutObjectValues, ctx: z.RefinementCtx, t: Translate) {
  if (values.same_as_main) return;
  if (values.line1.length < 3) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['line1'],
      message: t('mweb.checkout.validation.line1Required'),
    });
  }
  if (values.city.length < 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['city'],
      message: t('mweb.checkout.validation.cityRequired'),
    });
  }
  if (values.state.length < 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['state'],
      message: t('mweb.checkout.validation.stateRequired'),
    });
  }
  if (!PINCODE_LOOSE.test(values.pincode)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['pincode'],
      message: t('mweb.checkout.validation.pincodeInvalid'),
    });
  }
}

/** GSTIN and the separate billing email are optional everywhere — checked only
 * once the buyer typed something. */
function addOptionalFieldIssues(values: CheckoutObjectValues, ctx: z.RefinementCtx, t: Translate) {
  if (values.billing_email !== '' && !EMAIL.test(values.billing_email)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['billing_email'],
      message: t('mweb.checkout.validation.billingEmailInvalid'),
    });
  }
  if (values.has_gstin && values.gstin !== '' && !GSTIN.test(values.gstin.toUpperCase())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['gstin'],
      message: t('mweb.checkout.validation.gstinInvalid'),
    });
  }
}

/** Pod checkout requires billing details for its invoice. */
export function makeCheckoutSchema(t: Translate = fallbackT) {
  return makeCheckoutObject(t).superRefine((values, ctx) => {
    addAddressIssues(values, ctx, t);
    addOptionalFieldIssues(values, ctx, t);
  });
}

/**
 * Product checkout: the order is physically delivered, so on top of the address
 * it needs a number the courier can call. An account need not hold one, so it
 * is typed here (a saved address or the profile only prefills it).
 */
export function makeProductCheckoutSchema(t: Translate = fallbackT) {
  return makeCheckoutSchema(t).superRefine((values, ctx) => {
    if (!PHONE_INTL.test(toDigits(values.delivery_phone))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['delivery_phone'],
        message: t('mweb.checkout.validation.phoneInvalid'),
      });
    }
  });
}

export const checkoutSchema = makeCheckoutSchema();

export const productCheckoutSchema = makeProductCheckoutSchema();

export type CheckoutFormValues = z.infer<typeof checkoutSchema>;

/** Read-only contact shown on the checkout summary, resolved from the loaded
 * profile so the card never depends solely on the form-prefill timing. */
export interface CheckoutContact {
  name: string;
  email: string;
  phone_extension: string;
  phone_number: string;
}

/** Compact read-only shape of the user's saved main address (checkout summary). */
export interface CheckoutMainAddress {
  line1: string;
  line2: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
}

export const checkoutDefaults: CheckoutFormValues = {
  full_name: '',
  email: '',
  phone_extension: '+91',
  phone_number: '',
  delivery_phone: '',
  same_as_main: false,
  line1: '',
  line2: '',
  landmark: '',
  city: '',
  state: '',
  pincode: '',
  country: 'India',
  billing_email: '',
  has_gstin: false,
  gstin: '',
  save_as_main: false,
  simulate_failure: false,
};
