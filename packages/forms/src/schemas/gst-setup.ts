import { z } from 'zod';
import { GSTIN, HSN_CODE, SAC_CODE, TAN } from '@duncit/regex';

import type { Translate } from './translate';

/**
 * Finance › GST & tax: Duncit's tax identity and the GST rate of each kind of
 * payment. The bounds are the server's (`gstSetup.ts`), which checks every rule
 * again. Rates arrive from text fields, so each is read as a number here.
 */

/** The highest percent any rate may be — the server's own bound. */
export const GST_SETUP_RATE_MAX = 50;
/** A venue food bill carries a whole percent up to this. */
export const GST_SETUP_RESTAURANT_MAX = 28;
export const GST_SETUP_MAX_ROWS = 200;
const MAX_SLABS = 20;

/** An empty box is refused rather than read as 0, which would silently zero a rate. */
const isRate = (value: string) => value !== '' && Number(value) >= 0 && Number(value) <= GST_SETUP_RATE_MAX;

const rate = (message: string) =>
  z
    .union([z.string(), z.number()])
    .transform((value) => String(value).trim())
    .refine(isRate, message)
    .transform(Number);

/** A tax id that may be left empty; stored upper-cased. */
const taxId = (pattern: RegExp, message: string) =>
  z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .refine((value) => value === '' || pattern.test(value), message);

export function makeGstBusinessSchema(t: Translate) {
  const tooLong = (max: number) => t('finance.gstSetup.validation.tooLong', { vars: { max } });
  return z.object({
    legal_name: z.string().trim().max(200, tooLong(200)),
    gstin: taxId(GSTIN, t('finance.gstSetup.validation.gstin')),
    tan: taxId(TAN, t('finance.gstSetup.validation.tan')),
    address: z.string().trim().max(500, tooLong(500)),
  });
}

export type GstBusinessValues = z.input<ReturnType<typeof makeGstBusinessSchema>>;
export type GstBusinessOutput = z.output<ReturnType<typeof makeGstBusinessSchema>>;

const slabsFrom = (value: string) =>
  value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

export function makeGstRatesSchema(t: Translate) {
  const rateMessage = t('finance.gstSetup.validation.rate', { vars: { max: GST_SETUP_RATE_MAX } });
  const row = z
    .object({ type: z.string(), enabled: z.boolean(), rate: rate(rateMessage) })
    .superRefine((value, ctx) => {
      if (value.type !== 'RESTAURANT_ORDER') return;
      if (Number.isInteger(value.rate) && value.rate <= GST_SETUP_RESTAURANT_MAX) return;
      ctx.addIssue({
        code: 'custom',
        path: ['rate'],
        message: t('finance.gstSetup.validation.restaurantRate', { vars: { max: GST_SETUP_RESTAURANT_MAX } }),
      });
    });
  const slabsMessage = t('finance.gstSetup.validation.slabs', {
    vars: { count: MAX_SLABS, max: GST_SETUP_RATE_MAX },
  });
  return z.object({
    types: z.array(row),
    valid_slabs: z
      .string()
      .refine((value) => {
        const parts = slabsFrom(value);
        return parts.length > 0 && parts.length <= MAX_SLABS && parts.every(isRate);
      }, slabsMessage)
      .transform((value) => slabsFrom(value).map(Number)),
    // Printed on commission invoices to sellers; none is issued while it is empty.
    commission_sac: z
      .string()
      .trim()
      .refine((value) => value === '' || SAC_CODE.test(value), t('finance.gstSetup.validation.sac'))
      .optional(),
    // Off keeps the GST inside the commission; on charges it to the seller on top.
    commission_gst_on_top: z.boolean().optional(),
  });
}

export type GstRatesValues = z.input<ReturnType<typeof makeGstRatesSchema>>;
export type GstRatesOutput = z.output<ReturnType<typeof makeGstRatesSchema>>;

/** Marks every row after the first that repeats a key. */
function refuseRepeats(keys: readonly string[], ctx: z.RefinementCtx, field: string, message: string) {
  keys.forEach((key, index) => {
    if (key && keys.indexOf(key) !== index) ctx.addIssue({ code: 'custom', path: [index, field], message });
  });
}

export function makeGstCategoriesSchema(t: Translate) {
  const rateMessage = t('finance.gstSetup.validation.rate', { vars: { max: GST_SETUP_RATE_MAX } });
  const event = z.object({
    category_id: z.string().min(1, t('finance.gstSetup.validation.category')),
    code: z
      .string()
      .trim()
      .refine((value) => value === '' || SAC_CODE.test(value), t('finance.gstSetup.validation.sac')),
    rate: rate(rateMessage),
  });
  const shop = z.object({
    label: z
      .string()
      .trim()
      .min(1, t('finance.gstSetup.validation.label'))
      .max(80, t('finance.gstSetup.validation.tooLong', { vars: { max: 80 } })),
    code: z.string().trim().regex(HSN_CODE, t('finance.gstSetup.validation.hsn')),
    rate: rate(rateMessage),
  });
  return z.object({
    event_rates: z
      .array(event)
      .max(GST_SETUP_MAX_ROWS)
      .superRefine((rows, ctx) => {
        const ids = rows.map((r) => r.category_id);
        refuseRepeats(ids, ctx, 'category_id', t('finance.gstSetup.validation.categoryRepeat'));
      }),
    shop_rates: z
      .array(shop)
      .max(GST_SETUP_MAX_ROWS)
      .superRefine((rows, ctx) => {
        const codes = rows.map((r) => r.code);
        refuseRepeats(codes, ctx, 'code', t('finance.gstSetup.validation.hsnRepeat'));
      }),
  });
}

export type GstCategoriesValues = z.input<ReturnType<typeof makeGstCategoriesSchema>>;
export type GstCategoriesOutput = z.output<ReturnType<typeof makeGstCategoriesSchema>>;

/** The highest room rate threshold Finance may set: the server's own bound. */
const TARIFF_THRESHOLD_MAX = 10_000_000;

/** When a hotel venue is specified premises, and what its restaurant is billed at. */
export function makeSpecifiedPremisesSchema(t: Translate) {
  const tariffMessage = t('finance.gstSetup.validation.tariffThreshold', { vars: { max: TARIFF_THRESHOLD_MAX } });
  const rateMessage = t('finance.gstSetup.validation.restaurantRate', { vars: { max: GST_SETUP_RESTAURANT_MAX } });
  return z.object({
    tariff_threshold: z
      .union([z.string(), z.number()])
      .transform((value) => Number(String(value).trim()))
      .refine((value) => value > 0 && value <= TARIFF_THRESHOLD_MAX, tariffMessage),
    restaurant_rate: rate(rateMessage).refine(
      (value) => Number.isInteger(value) && value <= GST_SETUP_RESTAURANT_MAX,
      rateMessage
    ),
  });
}

export type SpecifiedPremisesValues = z.input<ReturnType<typeof makeSpecifiedPremisesSchema>>;
export type SpecifiedPremisesOutput = z.output<ReturnType<typeof makeSpecifiedPremisesSchema>>;

/** The pod shop's view-only hold: on, the shop takes no orders until GSTIN and TAN are on file. */
export function makeShopOrderingSchema() {
  return z.object({ shop_needs_tax_ids: z.boolean() });
}

export type ShopOrderingValues = z.infer<ReturnType<typeof makeShopOrderingSchema>>;
