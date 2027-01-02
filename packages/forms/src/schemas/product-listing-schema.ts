import { z } from 'zod';
import { HSN_CODE } from '@duncit/regex';
import { PACKAGE_TYPES, PACKAGING_LIMITS, type ParcelDims } from '@duncit/utils';
import { COMMISSION_RANGE } from './product-listing';
import type { Translate } from './translate';

/**
 * Validation for a brand partner's product listing (Partner app + native Brand
 * Studio): the structural schema, the packaging/MRP rules the server enforces,
 * and the per-product settings form.
 */

const blank = (value: unknown) => value === '' || value === null || value === undefined;

const requiredNumber = (message: string) =>
  z.preprocess((value) => (blank(value) ? Number.NaN : Number(value)), z.number({ error: message }));

/** An optional number input — blank reads 0, "not entered". A variant's blank
 * parcel dimension ships with the product's; the bounds live in listingRules. */
const optionalNumber = z.preprocess((value) => (blank(value) ? 0 : Number(value)), z.number());

const optionSchema = z.object({
  name: z.string().trim().min(1, 'Option name is required').max(60, 'Option name is too long'),
  values: z.array(z.string().trim().min(1)).min(1, 'Add at least one value'),
});

const variantSchema = z.object({
  option_label: z.string().trim().max(120, 'Variant name is too long').default(''),
  option_values: z.array(z.object({ name: z.string(), value: z.string() })).default([]),
  sku: z.string().trim().max(60).default(''),
  color: z.string().trim().max(80).default(''),
  size_label: z.string().trim().max(120, 'Size label is too long').default(''),
  description: z.string().trim().min(20, 'Description must be at least 20 characters').max(2000),
  image_urls: z.array(z.string().trim().url('Use valid image URLs')).min(1, 'Add at least one image'),
  height_cm: optionalNumber,
  weight_kg: optionalNumber,
  length_cm: optionalNumber,
  breadth_cm: optionalNumber,
  unit_cost: requiredNumber('Enter the variant price').pipe(
    z.number().positive('Price must be greater than 0').max(1000000, 'Price cannot exceed ₹10,00,000'),
  ),
  mrp: optionalNumber,
  inventory_count: requiredNumber('Enter the variant stock').pipe(
    z.number().int('Stock must be a whole number').min(0, 'Stock cannot be negative').max(1000000),
  ),
});

const categoryRowSchema = z
  .object({
    super_id: z.string(),
    super_name: z.string(),
    category_id: z.string(),
    category_name: z.string(),
    sub_id: z.string(),
    sub_name: z.string(),
  })
  .refine((value) => Boolean(value.super_id && value.category_id && value.sub_id), {
    message: 'Select a Super category, Category and Sub category',
  });

const hasStock = (variants: { inventory_count: number }[]) =>
  variants.reduce((sum, variant) => sum + (Number(variant.inventory_count) || 0), 0) >= 1;

export const productListingSchema = z.object({
  categories: z.array(categoryRowSchema).min(1, 'Add at least one category'),
  product_name: z.string().trim().min(3, 'Product title is too short').max(160).min(1, 'Product title is required'),
  height_cm: optionalNumber,
  weight_kg: optionalNumber,
  length_cm: optionalNumber,
  breadth_cm: optionalNumber,
  package_type: z.enum(PACKAGE_TYPES).default('BOX'),
  hsn_code: z.string().trim().default(''),
  is_fragile: z.boolean().default(false),
  is_liquid: z.boolean().default(false),
  shelf_life_days: z.preprocess((value) => (blank(value) ? null : Number(value)), z.number().nullable()),
  // Finance may set a rate up to 50% (the server's GST_PCT_MAX).
  tax_percent: z.coerce.number().min(0).max(50),
  options: z.array(optionSchema).default([]),
  variants: z
    .array(variantSchema)
    .min(1, 'Add at least one variant')
    .refine(hasStock, { message: 'Total stock across variants must be at least 1' }),
  commission_pct: z
    .number()
    .min(COMMISSION_RANGE.min, `Commission starts at ${COMMISSION_RANGE.min}%`)
    .max(COMMISSION_RANGE.max, `Commission cannot exceed ${COMMISSION_RANGE.max}%`),
  delivery_target: z.literal('SHIPROCKET'),
  pickup_location_id: z.string().min(1, 'Select a pickup address'),
  free_delivery_above: z.preprocess(
    (value) => (blank(value) ? null : Number(value)),
    z
      .number({ error: 'Enter a valid amount' })
      .min(0, 'Amount cannot be negative')
      .max(1000000, 'Amount cannot exceed ₹10,00,000')
      .nullable(),
  ),
});

type DimKey = keyof ParcelDims;
type Parcel = Record<DimKey, unknown>;
type IssuePath = (string | number)[];

const L = PACKAGING_LIMITS;
/** Each packed dimension's bounds, and the message naming it when it is missing. */
const PARCEL_RULES: Record<DimKey, { min: number; max: number; missing: string; range: string }> = {
  weight_kg: {
    min: L.minWeightKg,
    max: L.maxWeightKg,
    missing: 'partners.listProductsPage.weightRequired',
    range: 'partners.listProductsPage.weightRange',
  },
  length_cm: { min: L.minSideCm, max: L.maxSideCm, missing: 'partners.listProductsPage.lengthRequired', range: 'partners.listProductsPage.sideRange' },
  breadth_cm: { min: L.minSideCm, max: L.maxSideCm, missing: 'partners.listProductsPage.breadthRequired', range: 'partners.listProductsPage.sideRange' },
  height_cm: { min: L.minSideCm, max: L.maxSideCm, missing: 'partners.listProductsPage.heightRequired', range: 'partners.listProductsPage.sideRange' },
};
const DIM_KEYS = Object.keys(PARCEL_RULES) as DimKey[];

/** The values the rules read — the listing form's own fields. */
export interface ListingRuleValues extends Parcel {
  delivery_target: string;
  hsn_code: string;
  shelf_life_days: number | null;
  variants: (Parcel & { unit_cost: unknown; mrp: unknown })[];
}

type AddIssue = (path: IssuePath, message: string) => void;

/** One parcel's dimensions: blank (0) is an error only when `required`; a filled one is always bounded. */
function checkParcel(parcel: Parcel, at: IssuePath, required: boolean, t: Translate, add: AddIssue) {
  for (const key of DIM_KEYS) {
    const rule = PARCEL_RULES[key];
    const value = Number(parcel[key]) || 0;
    if (value === 0 && required) add([...at, key], t(rule.missing));
    if (value !== 0 && (value < rule.min || value > rule.max)) {
      add([...at, key], t(rule.range, { vars: { min: rule.min, max: rule.max } }));
    }
  }
}

function checkHsn(raw: string, required: boolean, t: Translate, add: AddIssue) {
  const code = raw.trim();
  if (code && !HSN_CODE.test(code)) add(['hsn_code'], t('partners.listProductsPage.hsnFormat'));
  if (!code && required) add(['hsn_code'], t('partners.listProductsPage.hsnRequired'));
}

/**
 * The packaging and MRP rules the server enforces on a listing, run in the form
 * so the partner sees them on the field. The product's parcel is what every
 * variant falls back to, so it (and the HSN code) is required once the listing
 * ships through ShipRocket; a variant's own parcel is optional but bounded.
 * MRP — the store's struck-through price — may never sit below the price.
 */
export function listingRules(t: Translate) {
  return (values: ListingRuleValues, ctx: z.RefinementCtx<ListingRuleValues>) => {
    const add: AddIssue = (path, message) => ctx.addIssue({ code: 'custom', path, message });
    const shiprocket = values.delivery_target === 'SHIPROCKET';
    checkParcel(values, [], shiprocket, t, add);
    checkHsn(values.hsn_code, shiprocket, t, add);
    const days = values.shelf_life_days;
    if (days !== null && !(Number.isInteger(days) && days >= 0)) {
      add(['shelf_life_days'], t('partners.listProductsPage.shelfLife'));
    }
    values.variants.forEach((variant, index) => {
      checkParcel(variant, ['variants', index], false, t, add);
      const mrp = Number(variant.mrp) || 0;
      if (mrp !== 0 && mrp < (Number(variant.unit_cost) || 0)) {
        add(['variants', index, 'mrp'], t('partners.listProductsPage.mrpBelowPrice'));
      }
    });
  };
}

/**
 * The schema the listing form validates with: the structural
 * `productListingSchema` plus the packaging and MRP rules, whose messages are
 * localized. They run even while another field has a type error (a variant's
 * blank price), so a missing parcel shows on the Product step, not at submit.
 */
export const makeProductListingSchema = (t: Translate) =>
  productListingSchema.superRefine(listingRules(t), {
    when: (payload) => typeof payload.value === 'object' && payload.value !== null,
  });

/** The longest return window a brand may offer on one product, in days. */
export const RETURN_WINDOW_MAX_DAYS = 30;

/** A product's own settings: the low-stock alert and how many days a buyer may return it (0 = no returns). Mirrors the server's bound; the server re-checks it. */
export const makeProductSettingsSchema = (t: Translate) => {
  const returnWindowInvalid = t('partners.productSettings.returnWindowInvalid', { vars: { max: RETURN_WINDOW_MAX_DAYS } });
  return z.object({
    low_stock_alert: z.coerce
      .number({ error: 'Enter a whole number' })
      .int('Enter a whole number')
      .min(0, 'Cannot be negative')
      .max(1000000),
    notify_low_stock: z.boolean(),
    return_window_days: z.coerce
      .number({ error: returnWindowInvalid })
      .int(returnWindowInvalid)
      .min(0, returnWindowInvalid)
      .max(RETURN_WINDOW_MAX_DAYS, returnWindowInvalid),
    country_of_origin: z.string().trim().max(80, t('partners.productSettings.originTooLong', { vars: { max: 80 } })).default(''),
    importer_details: z.string().trim().max(500, t('partners.productSettings.originTooLong', { vars: { max: 500 } })).default(''),
    warranty_terms: z.string().trim().max(200, t('partners.productSettings.originTooLong', { vars: { max: 200 } })).default(''),
    return_shipping: z.string().trim().max(200, t('partners.productSettings.originTooLong', { vars: { max: 200 } })).default(''),
  });
};

export type ProductSettingsValues = z.infer<ReturnType<typeof makeProductSettingsSchema>>;
