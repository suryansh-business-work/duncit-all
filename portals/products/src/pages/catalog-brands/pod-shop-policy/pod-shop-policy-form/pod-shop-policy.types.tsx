import { z } from 'zod';
import { RETURN_WINDOW_MAX_DAYS } from '@duncit/forms/schemas';
import { EMAIL, PHONE_TYPING } from '@duncit/regex';
import type { useTranslation } from '@duncit/shell';
import type { BrandPodShopPolicy } from '../queries';

type Translate = ReturnType<typeof useTranslation>['t'];

/** A yes/no rule that may also be left unset. */
export const CHOICES = ['default', 'yes', 'no'] as const;
export type Choice = (typeof CHOICES)[number];

const MAX_AMOUNT = 1_000_000;

const choiceOf = (value: boolean | null): Choice => {
  if (value === null) return 'default';
  return value ? 'yes' : 'no';
};
const booleanOf = (choice: Choice): boolean | null => (choice === 'default' ? null : choice === 'yes');
const numberText = (value: number | null) => (value === null ? '' : String(value));
const numberOrNull = (value: string) => (value === '' ? null : Number(value));

const digitCount = (value: string) => [...value].filter((char) => char >= '0' && char <= '9').length;
const isPhone = (value: string) => PHONE_TYPING.test(value) && digitCount(value) >= 7 && digitCount(value) <= 15;
const isAmount = (value: string) => {
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 && amount <= MAX_AMOUNT;
};
const isReturnWindow = (value: string) => {
  const days = Number(value);
  return Number.isInteger(days) && days >= 1 && days <= RETURN_WINDOW_MAX_DAYS;
};

/** The same bounds the server checks. A blank box means "not set". */
export const makePodShopPolicySchema = (t: Translate) => {
  const amount = z
    .string()
    .trim()
    .refine((value) => value === '' || isAmount(value), t('products.podShopPolicy.amountInvalid'));
  return z
    .object({
      returns: z.enum(CHOICES),
      return_window_days: z.string().trim(),
      delivery_fee: amount,
      free_delivery_min: amount,
      commission: z.enum(CHOICES),
      customer_care_phone: z
        .string()
        .trim()
        .max(30, t('products.podShopPolicy.phoneInvalid'))
        .refine((value) => value === '' || isPhone(value), t('products.podShopPolicy.phoneInvalid')),
      customer_care_email: z
        .string()
        .trim()
        .max(254, t('products.podShopPolicy.emailInvalid'))
        .refine((value) => value === '' || EMAIL.test(value), t('products.podShopPolicy.emailInvalid')),
    })
    .superRefine((values, ctx) => {
      if (values.returns !== 'yes' || isReturnWindow(values.return_window_days)) return;
      ctx.addIssue({
        code: 'custom',
        path: ['return_window_days'],
        message: t('products.podShopPolicy.daysInvalid', { vars: { max: RETURN_WINDOW_MAX_DAYS } }),
      });
    });
};

export type PodShopPolicyFormValues = z.infer<ReturnType<typeof makePodShopPolicySchema>>;

export const toPolicyFormValues = (policy: BrandPodShopPolicy): PodShopPolicyFormValues => ({
  returns: choiceOf(policy.returns_allowed),
  return_window_days: numberText(policy.return_window_days),
  delivery_fee: numberText(policy.delivery_fee),
  free_delivery_min: numberText(policy.free_delivery_min),
  commission: choiceOf(policy.commission_returned_on_refund),
  customer_care_phone: policy.customer_care_phone,
  customer_care_email: policy.customer_care_email,
});

/** The whole policy: what is blank or "not set" is sent as null and clears the stored value. */
export const toPolicyInput = (values: PodShopPolicyFormValues): BrandPodShopPolicy => ({
  returns_allowed: booleanOf(values.returns),
  return_window_days: values.returns === 'yes' ? Number(values.return_window_days) : null,
  delivery_fee: numberOrNull(values.delivery_fee),
  free_delivery_min: numberOrNull(values.free_delivery_min),
  commission_returned_on_refund: booleanOf(values.commission),
  customer_care_phone: values.customer_care_phone,
  customer_care_email: values.customer_care_email,
});
