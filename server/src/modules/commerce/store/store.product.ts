import { axesOf, optionValuesOf, optionsOf, photosOf } from './store.options';
import { EMPTY_STORE_LISTING, type IStoreListing } from './store.listing.model';
import type { IStoreProduct, IStoreProductVariant } from './storeProduct.model';
import { referencePrice, saleIsLive, type IStorePriceTrail } from './store.priceHistory';
import { iso, round2 } from './store.shared';

/**
 * The one reading of a store product as something a shopper buys: its price,
 * its stock, and the shapes the storefront renders. Cart, checkout and the
 * shelves all price through here, so a card, a cart line and the charge can
 * never disagree about what something costs or whether it is in stock.
 */

type ProductLike = Pick<IStoreProduct, 'product_name' | 'unit_cost' | 'inventory_count'> & {
  _id: unknown;
  sale_price?: number | null;
  sale_starts_at?: Date | null;
  sale_ends_at?: Date | null;
  price_trail?: IStorePriceTrail | null;
  variants?: readonly IStoreProductVariant[] | null;
  store?: IStoreListing | null;
};

export const listingOf = (p: { store?: IStoreListing | null }): IStoreListing => ({
  ...EMPTY_STORE_LISTING,
  ...((p.store as any)?.toObject?.() ?? p.store),
});

/** The product-level units free to sell. */
export const productAvailable = (p: ProductLike) => Math.max(0, Number(p.inventory_count) || 0);

/** A variant's sellable units: its own count, capped by the product's pool. */
export const variantAvailable = (p: ProductLike, v: Pick<IStoreProductVariant, 'inventory_count'>) =>
  Math.max(0, Math.min(Number(v.inventory_count) || 0, productAvailable(p)));

export const findVariant = (p: ProductLike, variantId: string) =>
  variantId ? ((p.variants ?? []).find((v) => String(v._id) === variantId) ?? null) : null;

export const discountPct = (price: number, was: number) =>
  was > price && was > 0 ? Math.round(((was - price) / was) * 100) : 0;

/**
 * What one unit costs right now, for a variant or the product. The sale price
 * counts only inside its window, by the server's clock, so a card, the cart and
 * the charge all fall back together the moment the sale ends. `mrp` is the
 * printed price, shown as such; a percentage off is only ever counted from
 * `lowest_price_30d`, the lowest price of the 30 days before this one began.
 */
export function unitPriceOf(p: ProductLike, variant: IStoreProductVariant | null, now = new Date()) {
  const listing = listingOf(p);
  const unit = variant ?? p;
  const onSale = saleIsLive(unit, { starts_at: p.sale_starts_at ?? null, ends_at: p.sale_ends_at ?? null }, now);
  const price = round2(Number(onSale ? unit.sale_price : unit.unit_cost) || 0);
  const lowest = referencePrice(unit, onSale, now);
  const ownMrp = Number(variant?.mrp) || 0;
  const mrp = round2(Math.max(ownMrp || Number(listing.mrp) || 0, 0));
  return {
    price,
    mrp: mrp > price ? mrp : 0,
    lowest_price_30d: lowest,
    discount_pct: discountPct(price, lowest ?? 0),
    sale_ends_at: onSale ? iso(p.sale_ends_at) : null,
  };
}

/** Units available for one line: the variant's, else the product's. */
export function availableFor(p: ProductLike, variant: IStoreProductVariant | null) {
  return variant ? variantAvailable(p, variant) : productAvailable(p);
}

/** Most units one order may carry: the listing cap, else the store-wide one. */
export function maxPerOrder(p: ProductLike, settingsCap: number) {
  const listingCap = Number(listingOf(p).max_per_order) || 0;
  const caps = [listingCap, settingsCap].filter((n) => n > 0);
  return caps.length ? Math.min(...caps) : settingsCap;
}

/** The cheapest in-stock variant — what a card leads with. Falls back to any. */
function leadVariant(p: ProductLike): IStoreProductVariant | null {
  const variants = p.variants ?? [];
  if (variants.length === 0) return null;
  const inStock = variants.filter((v) => variantAvailable(p, v) > 0);
  const pool = inStock.length ? inStock : variants;
  const now = new Date();
  const costOf = (v: IStoreProductVariant) => unitPriceOf(p, v, now).price;
  return pool.reduce((min, v) => (costOf(v) < costOf(min) ? v : min), pool[0]);
}

/** Total sellable units across the product (or its variants). */
export function totalAvailable(p: ProductLike) {
  const variants = p.variants ?? [];
  if (variants.length === 0) return productAvailable(p);
  return Math.min(
    productAvailable(p),
    variants.reduce((sum, v) => sum + (Number(v.inventory_count) || 0), 0)
  );
}

export interface RatingSummary {
  average: number;
  count: number;
}

const NO_RATING: RatingSummary = { average: 0, count: 0 };

/** The sizes a card offers: each with its own price and whether it is in stock. */
function cardOptionsOf(p: ProductLike) {
  return (p.variants ?? []).map((v) => ({
    variant_id: String(v._id),
    label: v.option_label,
    ...unitPriceOf(p, v),
    in_stock: variantAvailable(p, v) > 0,
  }));
}

/** A product as a shelf card. `bestseller` comes from units sold (`bestsellerIds`), never from typed text. */
export function toStoreCard(p: any, rating: RatingSummary | undefined, bestseller: boolean) {
  const listing = listingOf(p);
  const lead = leadVariant(p);
  // The product's cover leads, so a shelf reads as one set; the variant's own photo shows on hover.
  const images: string[] = [...new Set<string>([...(p.images ?? []), ...(lead?.images ?? [])])].filter(Boolean);
  const available = totalAvailable(p);
  return {
    id: String(p._id),
    slug: listing.slug,
    title: listing.title || p.product_name,
    brand_id: p.brand_id ? String(p.brand_id) : null,
    brand_name: p.brand_name ?? '',
    image_url: images[0] ?? '',
    hover_image_url: images[1] ?? '',
    ...unitPriceOf(p, lead),
    has_variants: (p.variants ?? []).length > 0,
    lead_variant_id: lead ? String(lead._id) : '',
    in_stock: available > 0,
    low_stock: available > 0 && available <= Number(p.low_stock_alert || 0),
    is_bestseller: bestseller,
    // The tag operators once typed is no longer shown; older storefront pages still ask for it.
    badge: '',
    featured: listing.featured,
    rating: (rating ?? NO_RATING).average,
    rating_count: (rating ?? NO_RATING).count,
    short_description: p.short_description ?? '',
    offer_text: listing.offer_text ?? '',
    options: cardOptionsOf(p),
  };
}

/** What a store product's variants differ by, as the picker lists it. */
export function variantOptionsOf(p: any) {
  const variants: IStoreProductVariant[] = p.variants ?? [];
  return optionsOf(p.variant_option, variants);
}

/** One purchasable variant as the product page lists it. */
export function toStoreVariant(p: any, v: IStoreProductVariant) {
  const available = variantAvailable(p, v);
  return {
    id: String(v._id),
    label: v.option_label,
    option_values: optionValuesOf(axesOf(p.variant_option, p.variants), v.option_label),
    sku: v.sku,
    ...unitPriceOf(p, v),
    available,
    in_stock: available > 0,
    images: photosOf(p.variant_option, p.variants, v),
    weight_kg: Number(v.weight_kg) || 0,
  };
}
