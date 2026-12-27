import type { GraphQLContext } from '@context';
import { cardsFor, listedFilter, storeCatalogService } from './store.catalog.service';
import { listingOf, totalAvailable } from './store.product';
import { resolveOwner, toObjectIds } from './store.shared';
import { StoreCartModel } from './storeCart.model';
import { StoreProductModel, type IStoreProduct } from './storeProduct.model';

/** Most products the operator may pick to go with one. */
export const MAX_PAIRS = 3;

/** Listed, in stock and not already there: the picks for these products, first product's first. */
async function pickedFor(ids: readonly unknown[], leaveOut: ReadonlySet<string>) {
  const rows = await StoreProductModel.find({ _id: { $in: toObjectIds(ids) } }).select('store.pairs_with').lean<IStoreProduct[]>();
  const byId = new Map(rows.map((row) => [String(row._id), listingOf(row).pairs_with]));
  const wanted = [...new Set(ids.flatMap((id) => (byId.get(String(id)) ?? []).map(String)))].filter((id) => !leaveOut.has(id));
  if (wanted.length === 0) return [];
  const docs = await StoreProductModel.find(listedFilter({ _id: { $in: toObjectIds(wanted) } })).lean<IStoreProduct[]>();
  const found = new Map(docs.filter((d) => totalAvailable(d) > 0).map((d) => [String(d._id), d]));
  return cardsFor(wanted.map((id) => found.get(id)).filter(Boolean));
}

/** What the operator says goes well with a product; empty when nothing is picked. */
export const pairsOf = async (productId: string) => (await pickedFor([productId], new Set([productId]))).slice(0, MAX_PAIRS);

/**
 * Two things worth adding to this cart: the operator's picks for what is in it,
 * else products like the last one added. Never something already in the cart.
 */
export async function cartSuggestions(ctx: GraphQLContext, token?: string | null, limit = 2) {
  const { owner_key } = resolveOwner(ctx, token);
  const cart = await StoreCartModel.findOne({ owner_key }).select('items').lean();
  const ids = (cart?.items ?? []).map((i) => String(i.product_id)).reverse();
  if (ids.length === 0) return [];
  const inCart = new Set(ids);
  const picked = await pickedFor(ids, inCart);
  if (picked.length >= limit) return picked.slice(0, limit);
  const seen = new Set([...inCart, ...picked.map((p) => p.id)]);
  const related = (await storeCatalogService.related(ids[0], 12)).filter((p) => p.in_stock && !seen.has(p.id));
  return [...picked, ...related].slice(0, limit);
}
