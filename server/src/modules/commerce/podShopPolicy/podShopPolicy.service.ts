import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { InventoryProductModel, RETURN_WINDOW_MAX_DAYS } from '@modules/venues/inventory/inventory.model';
import { badIntake, requiredEmail, requiredPhone, trimmed } from '@services/redress/redress.intake';
import { policyOut, type BrandPodShopPolicy } from './podShopPolicy.rules';
import { podShopTermsService } from './podShopTerms.service';

export type BrandPodShopPolicyInput = { [K in keyof BrandPodShopPolicy]?: BrandPodShopPolicy[K] | null };

const MAX_AMOUNT = 1_000_000;

/** What a buyer must be shown that is still not on record. */
export type PodShopGapCode =
  | 'SELLER_NAME'
  | 'SELLER_ADDRESS'
  | 'SELLER_GSTIN'
  | 'CUSTOMER_CARE'
  | 'COUNTRY_OF_ORIGIN'
  | 'GRIEVANCE_OFFICER';

function amount(label: string, value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (!Number.isFinite(value) || value < 0 || value > MAX_AMOUNT) badIntake(`Enter a valid ${label}`);
  return Math.round(value * 100) / 100;
}

/** The whole policy, checked. A field left out is cleared, which puts the product's own setting back. */
export function cleanPolicy(input: BrandPodShopPolicyInput): BrandPodShopPolicy {
  const returnsAllowed = input.returns_allowed ?? null;
  const days = returnsAllowed === true ? (input.return_window_days ?? null) : null;
  if (returnsAllowed === true && (days === null || !Number.isInteger(days) || days < 1 || days > RETURN_WINDOW_MAX_DAYS)) {
    badIntake(`Return window must be 1–${RETURN_WINDOW_MAX_DAYS} days`);
  }
  const phone = trimmed(input.customer_care_phone);
  const email = trimmed(input.customer_care_email);
  return {
    returns_allowed: returnsAllowed,
    return_window_days: days,
    delivery_fee: amount('delivery fee', input.delivery_fee),
    free_delivery_min: amount('free delivery minimum', input.free_delivery_min),
    commission_returned_on_refund: input.commission_returned_on_refund ?? null,
    customer_care_phone: phone ? requiredPhone(phone) : '',
    customer_care_email: email ? requiredEmail(email) : '',
  };
}

const notFound = (): never => {
  throw new GraphQLError('Brand not found', { extensions: { code: 'NOT_FOUND' } });
};

async function brandOf(brandId: string) {
  const brand = Types.ObjectId.isValid(brandId) ? await EcommBrandModel.findById(brandId) : null;
  return brand ?? notFound();
}

const NO_ORIGIN = { $in: ['', null] };

export const podShopPolicyService = {
  async get(brandId: string) {
    return policyOut((await brandOf(brandId)).pod_shop_policy);
  },

  async save(brandId: string, input: BrandPodShopPolicyInput, actorId: string) {
    const brand = await brandOf(brandId);
    const before = policyOut(brand.pod_shop_policy);
    const next = cleanPolicy(input);
    // A save (not updateOne) so the brand's change log records who set what.
    brand.pod_shop_policy = next;
    await brand.save();
    logs.server.info('pod-shop-policy', 'save', {
      actorId,
      brandId,
      changed: Object.keys(next).filter((key) => before[key as keyof BrandPodShopPolicy] !== next[key as keyof BrandPodShopPolicy]),
    });
    return next;
  },

  /** What is still missing for one brand's products, or for Duncit's own when no brand is named. */
  async gaps(brandId?: string | null) {
    const [seller, officer, withoutOrigin] = await Promise.all([
      podShopTermsService.seller(brandId ? String((await brandOf(brandId))._id) : ''),
      podShopTermsService.grievanceOfficer(),
      InventoryProductModel.countDocuments({
        ...(brandId ? { brand_id: brandId } : { ownership: 'DUNCIT' }),
        is_active: true,
        country_of_origin: NO_ORIGIN,
      }),
    ]);
    const missing: { code: PodShopGapCode; count: number }[] = [];
    const need = (code: PodShopGapCode, isMissing: boolean, count = 1) => {
      if (isMissing) missing.push({ code, count });
    };
    need('SELLER_NAME', !seller?.business_name);
    need('SELLER_ADDRESS', !seller?.address);
    // A business below the GST threshold has none, so only a brand (which must hold one to sell) is asked.
    need('SELLER_GSTIN', Boolean(brandId) && !seller?.gstin);
    need('CUSTOMER_CARE', !seller?.phone && !seller?.email);
    need('COUNTRY_OF_ORIGIN', withoutOrigin > 0, withoutOrigin);
    need('GRIEVANCE_OFFICER', !officer);
    return missing;
  },
};
