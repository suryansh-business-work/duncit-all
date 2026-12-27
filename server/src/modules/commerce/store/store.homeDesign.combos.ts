import { isTestServer } from '@config/url-configs';
import { StoreComboModel } from './storeCombo.model';
import { StoreProductModel, type IStoreProduct } from './storeProduct.model';

/** Sets of things already on the shelf, by the products' page slugs. The offers are examples for the operator to change. */
const COMBOS = [
  { slug: 'puppy-starter', name: 'Puppy starter', description: 'First food, a steel bowl and something to train with.', offer_value: 10, products: ['dog-food', 'duncit-stainless-steel-pet-bowl', 'duncit-chicken-jerky-dog-treats'] },
  { slug: 'walk-kit', name: 'Walk kit', description: 'A harness that stays put, a leash, and wipes for the way home.', offer_value: 12, products: ['duncit-dog-harness', 'duncit-nylon-dog-leash-1-5-m', 'duncit-dog-wipes'] },
  { slug: 'cat-playtime', name: 'Cat playtime', description: 'A wand to chase and a post to scratch.', offer_value: 10, products: ['duncit-feather-teaser-wand-cat-toy', 'duncit-sisal-cat-scratching-post'] },
] as const;

/** A product as the set carries it: one unit, in its first size when it has sizes. */
const itemOf = (p: IStoreProduct) => ({ product_id: p._id, variant_id: p.variants[0] ? String(p.variants[0]._id) : '', qty: 1 });

/**
 * Example combos, written once. On a test server they are live, so the page can
 * be looked at; on production they wait switched off, because a discount only
 * starts when the operator says so.
 */
export async function seedCombos() {
  if (await StoreComboModel.exists({})) return;
  const is_active = await isTestServer();
  const slugs = COMBOS.flatMap((c) => [...c.products]);
  const products = await StoreProductModel.find({ status: 'PUBLISHED', 'store.slug': { $in: slugs } }).lean<IStoreProduct[]>();
  const bySlug = new Map(products.map((p) => [p.store.slug, p]));
  const whole = COMBOS.map(({ products: wanted, ...combo }) => ({ ...combo, found: wanted.flatMap((slug) => bySlug.get(slug) ?? []), size: wanted.length })).filter((c) => c.found.length === c.size);
  await StoreComboModel.create(whole.map(({ found, size: _size, ...combo }, sort_order) => ({ ...combo, offer_type: 'PERCENT' as const, items: found.map(itemOf), is_active, sort_order })));
}
