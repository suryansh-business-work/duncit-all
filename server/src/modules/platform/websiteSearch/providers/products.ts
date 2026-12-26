import type { Types } from 'mongoose';
import { StoreProductModel } from '@modules/commerce/store/storeProduct.model';
import { listedFilter } from '@modules/commerce/store/store.catalog.service';
import { findPublic } from '../websiteSearch.find';
import { snippetOf } from '../websiteSearch.text';
import type { WebsiteSearchProvider } from '../websiteSearch.types';
import { picture } from './media';

interface ProductRow {
  _id: Types.ObjectId;
  product_name: string;
  brand_name?: string;
  images?: string[];
  variants?: { images?: string[] }[];
  store: { slug: string; title?: string; seo_description?: string };
}

/** Published products of the pet store (ecomm.duncit.com), and only those. */
export const searchProducts: WebsiteSearchProvider = async ({ words, limit, urls }) => {
  const { docs, total } = await findPublic<ProductRow>(
    StoreProductModel,
    {
      base: listedFilter({ 'store.slug': { $nin: ['', null] } }),
      titleFields: ['product_name', 'store.title'],
      elsewhere: (_word, rx) => [{ brand_name: rx }, { 'store.search_keywords': rx }, { 'store.seo_description': rx }],
      sort: { 'store.sold_count': -1, _id: -1 },
      select: 'product_name brand_name images variants.images store.slug store.title store.seo_description',
    },
    words,
    limit
  );
  const hits = docs.map((product) => ({
    id: String(product._id),
    title: product.store.title || product.product_name,
    snippet: snippetOf(product.store.seo_description, words),
    url: `${urls.ecommUrl}/p/${encodeURIComponent(product.store.slug)}`,
    image_url: picture(...(product.images ?? []), ...(product.variants ?? []).flatMap((variant) => variant.images ?? [])),
    place: product.brand_name ?? '',
    starts_at: '',
  }));
  return { total, hits };
};
