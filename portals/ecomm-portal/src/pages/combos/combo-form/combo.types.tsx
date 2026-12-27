import { z } from 'zod';
import { numberText, toNumber } from '../../../lib/format';
import { makeRules } from '../../../lib/rules';
import type { Translate } from '../../../lib/translate';
import type { StoreCombo } from '../../../queries/combos';

/** What the server keeps in one set. */
export const MAX_COMBO_PRODUCTS = 6;
export const MAX_COMBO_QTY = 10;
const MAX_PERCENT = 90;

/** Mirrors the server's `StoreComboInput`; the server also checks a fixed price against what the products cost. */
export const makeComboSchema = (t: Translate) => {
  const r = makeRules(t);
  const qtyRange = t('ecommPortal.combos.qtyRange', { vars: { max: MAX_COMBO_QTY } });
  return z
    .object({
      name: r.requiredText(100),
      slug: r.optionalText(100),
      description: r.optionalText(400),
      image_url: r.optionalHttpsUrl(),
      offer_type: z.enum(['PERCENT', 'FIXED_PRICE']),
      offer_value: r.amount().refine((value) => Number(value) > 0, t('ecommPortal.combos.offerRequired')),
      allow_coupon: z.boolean(),
      items: z
        .array(
          z.object({
            product_id: z.string(),
            variant_id: z.string(),
            /** Set once the product is read: it comes in sizes or colours, so one must be chosen. */
            needs_variant: z.boolean(),
            qty: r.whole().refine((value) => Number(value) >= 1 && Number(value) <= MAX_COMBO_QTY, qtyRange),
          }),
        )
        .max(MAX_COMBO_PRODUCTS),
      starts_at: z.string(),
      ends_at: z.string(),
      is_active: z.boolean(),
    })
    .superRefine((values, ctx) => {
      if (values.offer_type === 'PERCENT' && Number(values.offer_value) > MAX_PERCENT) {
        ctx.addIssue({ code: 'custom', path: ['offer_value'], message: t('ecommPortal.combos.percentMax', { vars: { max: MAX_PERCENT } }) });
      }
      if (values.items.reduce((sum, item) => sum + Number(item.qty), 0) < 2) {
        ctx.addIssue({ code: 'custom', path: ['items'], message: t('ecommPortal.combos.itemsMin') });
      }
      values.items.forEach((item, index) => {
        if (item.needs_variant && !item.variant_id) {
          ctx.addIssue({ code: 'custom', path: ['items', index, 'variant_id'], message: t('ecommPortal.combos.chooseVariant') });
        }
      });
      if (values.starts_at && values.ends_at && values.ends_at <= values.starts_at) {
        ctx.addIssue({ code: 'custom', path: ['ends_at'], message: t('ecommPortal.homePage.endsAfterStart') });
      }
    });
};

export type ComboValues = z.infer<ReturnType<typeof makeComboSchema>>;

export const toComboValues = (combo: StoreCombo | null): ComboValues => ({
  name: combo?.name ?? '',
  slug: combo?.slug ?? '',
  description: combo?.description ?? '',
  image_url: combo?.image_url ?? '',
  offer_type: combo?.offer_type ?? 'PERCENT',
  offer_value: numberText(combo?.offer_value),
  allow_coupon: combo?.allow_coupon ?? false,
  items: (combo?.items ?? []).map((item) => ({
    product_id: item.product_id,
    variant_id: item.variant_id,
    needs_variant: item.variant_id !== '',
    qty: numberText(item.quantity),
  })),
  starts_at: combo?.starts_at ?? '',
  ends_at: combo?.ends_at ?? '',
  is_active: combo?.is_active ?? true,
});

export const toComboInput = (values: ComboValues) => ({
  ...values,
  offer_value: toNumber(values.offer_value),
  items: values.items.map(({ product_id, variant_id, qty }) => ({ product_id, variant_id, qty: toNumber(qty) })),
  starts_at: values.starts_at || null,
  ends_at: values.ends_at || null,
});
