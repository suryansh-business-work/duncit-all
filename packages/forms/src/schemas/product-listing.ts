import { PACKAGE_TYPES, type PackageType } from '@duncit/utils';

/**
 * A brand partner's product listing — the "Add Product" wizard of the Partner
 * app and the native Brand Studio: its values, how a saved listing becomes the
 * form, and how the form becomes the `ProductListingInput` the server takes.
 * (Partner Brand products; the ecomm.duncit.com store is a separate product.)
 */

/** ShipRocket is the only delivery a brand is offered now; a legacy listing may still carry HOST or VENUE. */
export type ProductListingDeliveryTarget = 'SHIPROCKET';

/** One Super → Category → Sub row a product is sold in — the shape `@duncit/category`'s picker emits. */
export interface ListingCategoryRow {
  super_id: string;
  super_name: string;
  category_id: string;
  category_name: string;
  sub_id: string;
  sub_name: string;
}

export const EMPTY_LISTING_CATEGORY: ListingCategoryRow = {
  super_id: '',
  super_name: '',
  category_id: '',
  category_name: '',
  sub_id: '',
  sub_name: '',
};

/** One resolved option value on a variant, e.g. { name: 'Size', value: 'M' }. */
export interface VariantOptionValue {
  name: string;
  value: string;
}

/** A product-level option, e.g. { name: 'Size', values: ['S','M','L'] }; variants are every combination. */
export interface ProductOptionValues {
  name: string;
  values: string[];
}

/** A purchasable variant with its own media, copy, price and stock; a blank parcel dimension ships in the product's. */
export interface ProductVariantValues {
  option_label: string;
  option_values: VariantOptionValue[];
  /** The partner's own stock code ('' = the server generates one). */
  sku: string;
  color: string;
  size_label: string;
  description: string;
  image_urls: string[];
  height_cm: number | string;
  weight_kg: number | string;
  length_cm: number | string;
  breadth_cm: number | string;
  unit_cost: number | string;
  /** Printed MRP the store strikes the price through from ('' = none). */
  mrp: number | string;
  inventory_count: number | string;
}

export interface ProductListingValues {
  categories: ListingCategoryRow[];
  product_name: string;
  /** The PACKED parcel of one unit — what ShipRocket rates, and every variant's fallback. */
  height_cm: number | string;
  weight_kg: number | string;
  length_cm: number | string;
  breadth_cm: number | string;
  package_type: PackageType;
  /** GST HSN code, 4-8 digits. */
  hsn_code: string;
  is_fragile: boolean;
  is_liquid: boolean;
  /** Days a sealed unit stays good ('' = doesn't expire). */
  shelf_life_days: number | string;
  /** GST rate, in percent. */
  tax_percent: number;
  options: ProductOptionValues[];
  variants: ProductVariantValues[];
  commission_pct: number;
  /** `SHIPROCKET` for every new listing; an older one keeps the target it was saved with. */
  delivery_target: string;
  /** The brand pickup address (BrandPickupLocation) this product ships from. */
  pickup_location_id: string;
  /** Line subtotal at/above which delivery is free ('' = no offer). */
  free_delivery_above: number | string;
}

/** The GST rates offered until Finance's are read, and the one a new listing starts on. */
export const GST_RATE_OPTIONS = [0, 5, 12, 18, 28] as const;
export const DEFAULT_GST_RATE = 18;

/**
 * What the GST picker offers: the rates Finance has set (the built-in ones until
 * they are read), plus the listing's own, so a saved rate stays as it is.
 */
export const gstRateOptions = (financeRates: readonly number[] | null | undefined, current: number): number[] => {
  const rates = financeRates?.length ? financeRates : GST_RATE_OPTIONS;
  return [...new Set([...rates, current])].sort((a, b) => a - b);
};
const DEFAULT_COMMISSION = 15;
/** What a brand may offer Duncit on each sale, in percent. */
export const COMMISSION_RANGE = { min: 5, max: 50 } as const;

export const emptyVariant: ProductVariantValues = {
  option_label: '',
  option_values: [],
  sku: '',
  color: '#000000',
  size_label: '',
  description: '',
  image_urls: [],
  height_cm: '',
  weight_kg: '',
  length_cm: '',
  breadth_cm: '',
  unit_cost: '',
  mrp: '',
  inventory_count: '',
};

export const emptyListingValues: ProductListingValues = {
  categories: [{ ...EMPTY_LISTING_CATEGORY }],
  product_name: '',
  height_cm: '',
  weight_kg: '',
  length_cm: '',
  breadth_cm: '',
  package_type: 'BOX',
  hsn_code: '',
  is_fragile: false,
  is_liquid: false,
  shelf_life_days: '',
  tax_percent: DEFAULT_GST_RATE,
  options: [],
  variants: [{ ...emptyVariant }],
  commission_pct: DEFAULT_COMMISSION,
  delivery_target: 'SHIPROCKET',
  pickup_location_id: '',
  free_delivery_above: '',
};

/** The wizard's steps in order, and the fields each one's Next validates. */
export const PRODUCT_LISTING_STEP_FIELDS = [
  ['categories'],
  // The product's parcel sits on the Product step: it is every variant's fallback.
  ['product_name', 'weight_kg', 'length_cm', 'breadth_cm', 'height_cm', 'package_type', 'hsn_code', 'shelf_life_days', 'tax_percent'],
  ['variants'],
  ['commission_pct'],
  ['delivery_target', 'pickup_location_id', 'free_delivery_above'],
  [],
] as const satisfies readonly (readonly (keyof ProductListingValues)[])[];

const comboKey = (values: readonly VariantOptionValue[] | undefined) =>
  (values ?? []).map((value) => `${value.name}=${value.value}`).join('|');

const sizeFromValues = (values: readonly VariantOptionValue[]) =>
  values.find((value) => value.name.trim().toLowerCase() === 'size')?.value ?? '';

/**
 * The variant list as every combination of the product's options, keeping what
 * was already typed for a combination that still exists. With no complete
 * option, the current variants stay (or one blank).
 */
export function generateVariants(
  options: ProductOptionValues[],
  existing: ProductVariantValues[],
): ProductVariantValues[] {
  const active = options.filter((option) => option.name.trim() && option.values.length > 0);
  if (active.length === 0) return existing.length > 0 ? existing : [{ ...emptyVariant }];
  let combos: VariantOptionValue[][] = [[]];
  for (const option of active) {
    combos = combos.flatMap((combo) => option.values.map((value) => [...combo, { name: option.name.trim(), value }]));
  }
  const byKey = new Map(existing.map((variant) => [comboKey(variant.option_values), variant]));
  return combos.map((option_values) => {
    const label = option_values.map((value) => value.value).join(' / ');
    const previous = byKey.get(comboKey(option_values));
    if (previous) return { ...previous, option_values, option_label: label };
    return { ...emptyVariant, option_values, option_label: label, size_label: sizeFromValues(option_values) };
  });
}

/** A saved variant as the server sends it — any part may be missing. */
export interface ListingVariantSource {
  option_label?: string | null;
  option_values?: readonly { name?: string | null; value?: string | null }[] | null;
  sku?: string | null;
  color?: string | null;
  size_label?: string | null;
  description?: string | null;
  images?: string[] | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  length_cm?: number | null;
  breadth_cm?: number | null;
  unit_cost?: number | null;
  mrp?: number | null;
  inventory_count?: number | null;
}

/** One saved category row as the server sends it. */
export interface ListingCategorySource {
  super_category_id?: string | null;
  category_id?: string | null;
  sub_category_id?: string | null;
  super_category_name?: string | null;
  category_name?: string | null;
  sub_category_name?: string | null;
}

/** A saved listing as the server sends it. Older listings kept their one variant in the flat fields. */
export interface ProductListingSource extends Omit<ListingVariantSource, 'option_label' | 'option_values'>, ListingCategorySource {
  product_name?: string | null;
  image_url?: string | null;
  package_type?: string | null;
  hsn_code?: string | null;
  is_fragile?: boolean | null;
  is_liquid?: boolean | null;
  shelf_life_days?: number | null;
  tax_percent?: number | null;
  options?: readonly { name?: string | null; values?: string[] | null }[] | null;
  variants?: readonly ListingVariantSource[] | null;
  categories?: readonly ListingCategorySource[] | null;
  commission_pct?: number | null;
  delivery_target?: string | null;
  pickup_location_id?: string | null;
  free_delivery_above?: number | null;
}

const toNumberOrEmpty = (value: unknown): number | string =>
  value === null || value === undefined || value === '' ? '' : Number(value);

/** Parcel dimensions and MRP store 0 for "not set"; the form shows that as blank. */
const positiveOrEmpty = (value: unknown): number | string => (Number(value) > 0 ? Number(value) : '');

const mapVariant = (variant: ListingVariantSource): ProductVariantValues => ({
  option_label: variant.option_label ?? '',
  option_values: (variant.option_values ?? []).map((o) => ({ name: o.name ?? '', value: o.value ?? '' })),
  sku: variant.sku ?? '',
  color: variant.color || '#000000',
  size_label: variant.size_label ?? '',
  description: variant.description ?? '',
  image_urls: (variant.images ?? []),
  height_cm: positiveOrEmpty(variant.height_cm),
  weight_kg: positiveOrEmpty(variant.weight_kg),
  length_cm: positiveOrEmpty(variant.length_cm),
  breadth_cm: positiveOrEmpty(variant.breadth_cm),
  unit_cost: toNumberOrEmpty(variant.unit_cost),
  mrp: positiveOrEmpty(variant.mrp),
  inventory_count: toNumberOrEmpty(variant.inventory_count),
});

/** A legacy product's single variant, from its flat fields; its parcel stays blank (the product's own carries it). */
const variantFromFlat = (product: ProductListingSource): ProductVariantValues => ({
  option_label: product.size_label || product.color || 'Default',
  option_values: [],
  sku: product.sku ?? '',
  color: product.color || '#000000',
  size_label: product.size_label ?? '',
  description: product.description ?? '',
  image_urls: [...new Set([product.image_url, ...(product.images ?? [])].filter((url): url is string => Boolean(url)))],
  height_cm: '',
  weight_kg: '',
  length_cm: '',
  breadth_cm: '',
  unit_cost: toNumberOrEmpty(product.unit_cost),
  mrp: positiveOrEmpty(product.mrp),
  inventory_count: toNumberOrEmpty(product.inventory_count),
});

type ParcelKey = 'height_cm' | 'weight_kg' | 'length_cm' | 'breadth_cm';

/** The product's parcel; a listing saved before it had one starts each blank dimension from its first variant. */
const productParcel = (product: ProductListingSource, first: ProductVariantValues) => {
  const pick = (key: ParcelKey) => positiveOrEmpty(product[key]) || first[key];
  return { height_cm: pick('height_cm'), weight_kg: pick('weight_kg'), length_cm: pick('length_cm'), breadth_cm: pick('breadth_cm') };
};

const mapCategory = (category: ListingCategorySource): ListingCategoryRow => ({
  super_id: category.super_category_id ? String(category.super_category_id) : '',
  super_name: category.super_category_name ?? '',
  category_id: category.category_id ? String(category.category_id) : '',
  category_name: category.category_name ?? '',
  sub_id: category.sub_category_id ? String(category.sub_category_id) : '',
  sub_name: category.sub_category_name ?? '',
});

const categoriesFromProduct = (product: ProductListingSource): ListingCategoryRow[] => {
  if (product.categories && product.categories.length > 0) return product.categories.map(mapCategory);
  if (product.super_category_id && product.category_id && product.sub_category_id) {
    return [{ ...mapCategory(product), super_name: '', category_name: '', sub_name: '' }];
  }
  return [{ ...EMPTY_LISTING_CATEGORY }];
};

const packageTypeOf = (value: string | null | undefined): PackageType =>
  PACKAGE_TYPES.find((type) => type === value) ?? 'BOX';

/** The form's starting values: a saved listing, or a blank one. */
export function productToValues(product?: ProductListingSource | null): ProductListingValues {
  if (!product) {
    return { ...emptyListingValues, categories: [{ ...EMPTY_LISTING_CATEGORY }], variants: [{ ...emptyVariant }] };
  }
  // A listing saved before variants existed has none: its flat fields are the one variant.
  const [first = variantFromFlat(product), ...rest] = (product.variants ?? []).map(mapVariant);
  const variants = [first, ...rest];
  return {
    categories: categoriesFromProduct(product),
    product_name: product.product_name ?? '',
    ...productParcel(product, first),
    package_type: packageTypeOf(product.package_type),
    hsn_code: product.hsn_code ?? '',
    is_fragile: Boolean(product.is_fragile),
    is_liquid: Boolean(product.is_liquid),
    shelf_life_days: toNumberOrEmpty(product.shelf_life_days),
    tax_percent: product.tax_percent ?? DEFAULT_GST_RATE,
    options: (product.options ?? []).map((option) => ({ name: option.name ?? '', values: option.values ?? [] })),
    variants,
    commission_pct: product.commission_pct ?? DEFAULT_COMMISSION,
    // An edit keeps the listing's own delivery target — resetting it silently converted older listings.
    delivery_target: product.delivery_target ?? 'SHIPROCKET',
    pickup_location_id: product.pickup_location_id ?? '',
    free_delivery_above: toNumberOrEmpty(product.free_delivery_above),
  };
}

/** A blank SKU is left out so the server generates one; a typed one is sent uppercase. */
const skuInput = (sku: string) => {
  const clean = sku.trim().toUpperCase();
  return clean ? { sku: clean } : {};
};

const toVariantInput = (variant: ProductVariantValues) => ({
  option_label: variant.option_label,
  option_values: variant.option_values.map((value) => ({ name: value.name, value: value.value })),
  ...skuInput(variant.sku),
  color: variant.color,
  size_label: variant.size_label,
  description: variant.description,
  images: variant.image_urls,
  height_cm: Number(variant.height_cm) || 0,
  weight_kg: Number(variant.weight_kg) || 0,
  length_cm: Number(variant.length_cm) || 0,
  breadth_cm: Number(variant.breadth_cm) || 0,
  unit_cost: Number(variant.unit_cost) || 0,
  mrp: Number(variant.mrp) || 0,
  inventory_count: Number(variant.inventory_count) || 0,
});

/** The `moderateProductContent` input: the name, every variant's words, and every image once. */
export function buildProductModerationInput(values: ProductListingValues) {
  return {
    product_name: values.product_name,
    variants: values.variants.map((variant) => ({
      option_label: variant.option_label,
      size_label: variant.size_label,
      description: variant.description,
    })),
    image_urls: [...new Set(values.variants.flatMap((variant) => variant.image_urls))],
  };
}

/** Where a moderation finding belongs: its wizard step (Product = 1, Variants = 2) and, when it has one, its form field. */
export function productViolationTarget(field: string): { stepIndex: number; path: string | null } {
  if (field === 'product_name') return { stepIndex: 1, path: 'product_name' };
  if (field.startsWith('variants.')) return { stepIndex: 2, path: field };
  if (field === 'description' || field === 'image') return { stepIndex: 2, path: null };
  return { stepIndex: 1, path: null };
}

/** Blank means none — no free-delivery offer, a shelf life that never ends — never 0. */
const toNullableNumber = (value: number | string | null | undefined): number | null => {
  if (value == null || value === '') return null;
  const amount = Number(value);
  return Number.isNaN(amount) ? null : amount;
};

/**
 * The `ProductListingInput`. The first variant backfills the flat product
 * fields and the single category triple; the parcel is the product's own.
 */
export function toSubmitInput(values: ProductListingValues, brandId: string) {
  // The form always holds one variant; an empty list sends blank flat fields rather than throwing.
  const [primary = emptyVariant] = values.variants;
  const totalStock = values.variants.reduce((sum, variant) => sum + (Number(variant.inventory_count) || 0), 0);
  const categories = values.categories.map((category) => ({
    super_category_id: category.super_id,
    category_id: category.category_id,
    sub_category_id: category.sub_id,
    super_category_name: category.super_name,
    category_name: category.category_name,
    sub_category_name: category.sub_name,
  }));
  return {
    brand_id: brandId,
    categories,
    super_category_id: categories[0]?.super_category_id ?? '',
    category_id: categories[0]?.category_id ?? '',
    sub_category_id: categories[0]?.sub_category_id ?? '',
    product_name: values.product_name,
    options: values.options
      .filter((option) => option.name.trim() && option.values.length > 0)
      .map((option) => ({ name: option.name.trim(), values: option.values })),
    image_url: primary.image_urls[0] ?? '',
    images: primary.image_urls,
    description: primary.description,
    size_label: primary.size_label,
    height_cm: Number(values.height_cm) || 0,
    weight_kg: Number(values.weight_kg) || 0,
    length_cm: Number(values.length_cm) || 0,
    breadth_cm: Number(values.breadth_cm) || 0,
    package_type: values.package_type,
    hsn_code: values.hsn_code,
    is_fragile: values.is_fragile,
    is_liquid: values.is_liquid,
    shelf_life_days: toNullableNumber(values.shelf_life_days),
    tax_percent: values.tax_percent,
    color: primary.color,
    inventory_count: totalStock,
    unit_cost: Number(primary.unit_cost) || 0,
    mrp: Number(primary.mrp) || 0,
    variants: values.variants.map(toVariantInput),
    commission_pct: values.commission_pct,
    delivery_target: values.delivery_target,
    pickup_location_id: values.pickup_location_id,
    free_delivery_above: toNullableNumber(values.free_delivery_above),
  };
}

/** Available stock at/below the product's low-stock threshold (opt-in per product). */
export const isLowStock = (product: {
  notify_low_stock?: boolean | null;
  available_count?: number | null;
  inventory_count?: number | null;
  low_stock_alert?: number | null;
}) =>
  Boolean(product.notify_low_stock) &&
  Number(product.available_count ?? product.inventory_count ?? 0) <= Number(product.low_stock_alert ?? 0);
