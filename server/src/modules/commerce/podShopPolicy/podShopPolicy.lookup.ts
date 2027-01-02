import { Types, type ClientSession } from 'mongoose';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { policyOut, type BrandPodShopPolicy } from './podShopPolicy.rules';

/** The Pod Shop rules of these brands, by brand id. A brand id that is blank or unknown is left out. */
export async function brandPoliciesOf(
  brandIds: readonly unknown[],
  session?: ClientSession
): Promise<Map<string, BrandPodShopPolicy>> {
  const ids = [...new Set(brandIds.map((id) => String(id ?? '')))].filter((id) => Types.ObjectId.isValid(id));
  if (ids.length === 0) return new Map();
  const brands = await EcommBrandModel.find({ _id: { $in: ids } })
    .select('pod_shop_policy')
    .session(session ?? null)
    .lean();
  return new Map(brands.map((b) => [String(b._id), policyOut(b.pod_shop_policy)]));
}

/** One brand's rules, or null for a product with no brand. */
export async function brandPolicyOf(brandId: unknown, session?: ClientSession): Promise<BrandPodShopPolicy | null> {
  return (await brandPoliciesOf([brandId], session)).get(String(brandId ?? '')) ?? null;
}
