import { GraphQLError } from 'graphql';
import { VENUE_GSTIN_PATTERN } from '@modules/venues/venue/venue.constants';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { getFinanceSettings, type IFinanceSettings } from './finance.model';
import { TAN_PATTERN } from './gstDefaults';
import { isGstRegistered, isValidGstin, normalizeGstin } from './gstRegistration';

/**
 * Whether the pod shop takes orders, or is view only ("Coming soon").
 *
 * Finance switches the hold on (GST & tax › Business). While it is on, the shop
 * is view only until Duncit is GST-registered with a valid GSTIN and holds a
 * TAN, and a brand with no valid GSTIN stays view only after that. While the
 * hold is off (the default) the shop sells as it always has.
 *
 * Read again on every order, so removing the GSTIN or switching GST off closes a
 * held shop without anyone touching the switch.
 */
export const SHOP_CLOSED_MESSAGE = 'Pod Shop ordering opens soon';
export const BRAND_CLOSED_MESSAGE = 'This brand is not taking orders yet';

type ShopGateSource = Pick<
  IFinanceSettings,
  'gst_registered' | 'gst_pct' | 'business_gstin' | 'business_tan' | 'pod_shop_needs_tax_ids'
>;

export const isPodShopOpen = (doc: ShopGateSource): boolean =>
  doc.pod_shop_needs_tax_ids !== true ||
  (isGstRegistered(doc) && isValidGstin(normalizeGstin(doc.business_gstin)) && TAN_PATTERN.test(doc.business_tan ?? ''));

const brandCanSell = (brand: { gstin?: string | null }) => VENUE_GSTIN_PATTERN.test(normalizeGstin(brand.gstin));

export interface PodShopOrdering {
  open: boolean;
  /** Products of brands that are still view only while the shop is open. */
  closed_product_ids: string[];
}

/** What buyer apps read to show "Coming soon". */
export async function getPodShopOrdering(): Promise<PodShopOrdering> {
  const doc = await getFinanceSettings();
  const open = isPodShopOpen(doc);
  if (!open || doc.pod_shop_needs_tax_ids !== true) return { open, closed_product_ids: [] };
  const brands = await EcommBrandModel.find({}).select('gstin').lean();
  const closedBrands = brands.filter((brand) => !brandCanSell(brand)).map((brand) => brand._id);
  const products = await InventoryProductModel.find({ brand_id: { $in: closedBrands } }).select('_id').lean();
  return { open, closed_product_ids: products.map((product) => String(product._id)) };
}

const closed = (message: string): never => {
  throw new GraphQLError(message, { extensions: { code: 'FEATURE_DISABLED' } });
};

/**
 * The server's own refusal, so a hidden button is never the only thing holding
 * the line and an older app version cannot place an order either.
 */
export async function assertPodShopOrderingOpen(products: readonly { brand_id?: unknown }[]): Promise<void> {
  const doc = await getFinanceSettings();
  if (doc.pod_shop_needs_tax_ids !== true) return;
  if (!isPodShopOpen(doc)) closed(SHOP_CLOSED_MESSAGE);
  const brandIds = [...new Set(products.filter((p) => p.brand_id).map((p) => String(p.brand_id)))];
  if (brandIds.length === 0) return;
  const brands = await EcommBrandModel.find({ _id: { $in: brandIds } }).select('gstin').lean();
  if (brands.length !== brandIds.length || !brands.every(brandCanSell)) closed(BRAND_CLOSED_MESSAGE);
}
