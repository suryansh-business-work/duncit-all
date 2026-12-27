import { isTestServer } from '@config/url-configs';
import { StoreComboModel } from './storeCombo.model';
import { StoreProductModel, type IStoreProduct } from './storeProduct.model';

/** Sets of things already on the shelf, by the products' page slugs. The offers are examples for the operator to change. */
const COMBOS = [
  { slug: 'puppy-starter', name: 'Puppy starter', description: 'First food, a steel bowl and something to train with.', offer_value: 10, products: ['dog-food', 'duncit-stainless-steel-pet-bowl', 'duncit-chicken-jerky-dog-treats'] },
  { slug: 'walk-kit', name: 'Walk kit', description: 'A harness that stays put, a leash, and wipes for the way home.', offer_value: 12, products: ['duncit-dog-harness', 'duncit-nylon-dog-leash-1-5-m', 'duncit-dog-wipes'] },
  { slug: 'cat-playtime', name: 'Cat playtime', description: 'A wand to chase and a post to scratch.', offer_value: 10, products: ['duncit-feather-teaser-wand-cat-toy', 'duncit-sisal-cat-scratching-post'] },
  { slug: 'cat-mealtime', name: 'Cat mealtime', description: 'Dry food, a wet pouch to go with it, and a bowl.', offer_value: 10, products: ['cat-food', 'duncit-wet-cat-food', 'duncit-stainless-steel-pet-bowl'] },
  { slug: 'rainy-day', name: 'Rainy day', description: 'Out in the raincoat, wiped clean at the door.', offer_value: 10, products: ['duncit-waterproof-dog-raincoat', 'duncit-dog-wipes'] },
  { slug: 'play-and-nap', name: 'Play and nap', description: 'Something to tug, something to chew, and a bed for afterwards.', offer_value: 12, products: ['duncit-chew-rope-toy-set', 'duncit-rubber-chew-bone', 'duncit-cosy-orthopaedic-pet-bed'] },
] as const;

/** A product as the set carries it: one unit, in its first size when it has sizes. */
const itemOf = (p: IStoreProduct) => ({ product_id: p._id, variant_id: p.variants[0] ? String(p.variants[0]._id) : '', qty: 1 });

/**
 * Example combos: the ones the store does not have yet. On a test server they are live, so the page can
 * be looked at; on production they wait switched off, because a discount only
 * starts when the operator says so.
 */
export async function seedCombos() {
  const taken = new Set((await StoreComboModel.find({}).select('slug').lean()).map((c) => c.slug));
  const fresh = COMBOS.filter((c) => !taken.has(c.slug));
  const is_active = await isTestServer();
  const slugs = fresh.flatMap((c) => [...c.products]);
  const products = await StoreProductModel.find({ status: 'PUBLISHED', 'store.slug': { $in: slugs } }).lean<IStoreProduct[]>();
  const bySlug = new Map(products.map((p) => [p.store.slug, p]));
  const whole = fresh.map(({ products: wanted, ...combo }) => ({ ...combo, found: wanted.flatMap((slug) => bySlug.get(slug) ?? []), size: wanted.length })).filter((c) => c.found.length === c.size);
  await StoreComboModel.create(whole.map(({ found, size: _size, ...combo }, index) => ({ ...combo, offer_type: 'PERCENT' as const, items: found.map(itemOf), is_active, sort_order: taken.size + index })));
}
