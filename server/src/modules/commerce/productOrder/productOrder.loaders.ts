import { Types } from 'mongoose';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { loadOne, type CacheCarrier, type IdLike } from '@utils/request-cache';

const BRAND_NAME_BUCKET = 'orderLineBrandName';

async function fetchBrandNames(ids: string[]): Promise<Map<string, string>> {
  const valid = ids.filter((id) => Types.ObjectId.isValid(id));
  const brands = await EcommBrandModel.find({ _id: { $in: valid } }).select('brand_name').lean();
  return new Map(brands.map((brand) => [String(brand._id), brand.brand_name ?? '']));
}

/**
 * The name of the brand behind an order line — '' for a Duncit product (no
 * brand) or a brand no longer on record. Every line of a request shares one
 * read, however many orders the list holds.
 */
export async function loadBrandName(carrier: CacheCarrier, brandId: IdLike): Promise<string> {
  if (!brandId) return '';
  return (await loadOne(carrier, BRAND_NAME_BUCKET, String(brandId), fetchBrandNames)) ?? '';
}
