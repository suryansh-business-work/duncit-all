import { Types } from 'mongoose';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { legalInfoService } from '@modules/content/legalInfo/legalInfo.service';
import { grievanceService } from '@modules/content/grievance/grievance.service';
import { brandPolicyOf } from './podShopPolicy.lookup';
import { effectiveReturnDays, freeDeliveryFrom, type BrandPodShopPolicy } from './podShopPolicy.rules';

/** What the terms read off a product — a stored document or its public shape. */
export interface TermsProduct {
  brand_id?: unknown;
  delivery_target?: string | null;
  return_window_days?: number | null;
  free_delivery_above?: number | null;
  country_of_origin?: string | null;
  importer_details?: string | null;
  warranty_terms?: string | null;
  return_shipping?: string | null;
}

export interface PodShopSeller {
  business_name: string;
  address: string;
  gstin: string;
  phone: string;
  email: string;
  website: string;
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** Null when nothing is on record, so a page never draws an empty seller block. */
const sellerOrNull = (seller: PodShopSeller): PodShopSeller | null => (Object.values(seller).some(Boolean) ? seller : null);

/** A brand's address as one line; the country alone is not an address. */
export function brandAddress(brand: {
  address_line1?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  country?: string;
}): string {
  if (!text(brand.address_line1)) return '';
  return [brand.address_line1, brand.city, brand.state, brand.postal_code, brand.country].map(text).filter(Boolean).join(', ');
}

/** The business selling a product: the brand's own record, or Duncit's for a Duncit-owned product. */
async function sellerOf(brandId: string): Promise<PodShopSeller | null> {
  if (!brandId) {
    const duncit = await legalInfoService.get();
    return sellerOrNull({
      business_name: duncit.legal_name,
      address: duncit.registered_address,
      gstin: duncit.gstin,
      phone: duncit.support_phone,
      email: duncit.support_email,
      website: '',
    });
  }
  if (!Types.ObjectId.isValid(brandId)) return null;
  const brand = await EcommBrandModel.findById(brandId)
    .select('registered_business_name gstin address_line1 city state postal_code country website_url pod_shop_policy')
    .lean();
  if (!brand) return null;
  return sellerOrNull({
    business_name: text(brand.registered_business_name),
    address: brandAddress(brand),
    gstin: text(brand.gstin),
    phone: text(brand.pod_shop_policy?.customer_care_phone),
    email: text(brand.pod_shop_policy?.customer_care_email),
    website: text(brand.website_url),
  });
}

export function termsFrom(product: TermsProduct, policy: BrandPodShopPolicy | null) {
  const days = effectiveReturnDays(product.return_window_days, policy);
  // Only a courier-delivered product carries a delivery charge at all.
  const ships = product.delivery_target === 'SHIPROCKET';
  return {
    brand_id: product.brand_id ? String(product.brand_id) : '',
    returnable: days > 0,
    return_window_days: days,
    ships,
    delivery_fee: ships ? (policy?.delivery_fee ?? null) : null,
    free_delivery_above: ships ? freeDeliveryFrom(product.free_delivery_above, policy) : null,
    country_of_origin: text(product.country_of_origin),
    importer_details: text(product.importer_details),
    warranty_terms: text(product.warranty_terms),
    // Nothing to send back, nothing to charge for sending it.
    return_shipping: days > 0 ? text(product.return_shipping) : '',
  };
}

export const podShopTermsService = {
  async forProduct(product: TermsProduct) {
    return termsFrom(product, await brandPolicyOf(product.brand_id));
  },

  /** A product as a buyer is sold it: its return window is the brand's when the brand has set one. */
  async asSold<T extends TermsProduct>(product: T | null) {
    if (!product) return product;
    const policy = await brandPolicyOf(product.brand_id);
    // A brand with no returns rule leaves the product exactly as it is.
    if (policy?.returns_allowed == null) return product;
    return { ...product, return_window_days: effectiveReturnDays(product.return_window_days, policy) };
  },

  seller: (brandId: string) => sellerOf(brandId),

  /** Duncit's published Grievance Officer; null until Legal has named one. */
  async grievanceOfficer() {
    const officer = await grievanceService.officer();
    return officer.name ? officer : null;
  },
};
