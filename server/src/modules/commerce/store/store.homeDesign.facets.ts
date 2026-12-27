import { slugify } from './store.shared';
import { StoreFacetModel } from './storeTaxonomy.model';
import { StoreProductModel, type IStoreProduct } from './storeProduct.model';

/** What each product is, by its page slug, and the age printed on a food's pack. */
const TYPES: Readonly<Record<string, readonly string[]>> = {
  'Dry food': ['dog-food', 'duncit-s-adult-dog-food', 'cat-food'],
  'Wet food': ['duncit-wet-dog-food', 'duncit-wet-cat-food'],
  Treats: ['duncit-chicken-jerky-dog-treats'],
  Toys: ['duncit-rubber-chew-bone', 'duncit-chew-rope-toy-set', 'duncit-feather-teaser-wand-cat-toy', 'duncit-sisal-cat-scratching-post'],
  'Collars, harnesses and leashes': ['duncit-dog-harness', 'duncit-cat-harness', 'duncit-nylon-dog-leash-1-5-m', 'duncit-adjustable-nylon-dog-collar', 'duncit-purrfit-cat-collar'],
  Clothing: ['duncit-winter-knit-dog-sweater', 'duncit-waterproof-dog-raincoat', 'duncit-cotton-pet-bandana-pack-of-2'],
  Beds: ['duncit-cosy-orthopaedic-pet-bed'],
  'Bowls and bottles': ['duncit-stainless-steel-pet-bowl', 'duncit-portable-pet-water-bottle'],
  Grooming: ['duncit-dog-wipes', 'duncit-cat-wipes'],
};
const AGES: Readonly<Record<string, readonly string[]>> = {
  Puppy: ['dog-food'],
  Adult: ['duncit-s-adult-dog-food', 'cat-food', 'duncit-wet-dog-food', 'duncit-wet-cat-food'],
};

const labelsFrom = (table: Readonly<Record<string, readonly string[]>>, slug: string) => Object.keys(table).filter((label) => table[label].includes(slug));

/** The colours a product comes in, read from its own options ("Colour" or "Colour / Size"). */
const coloursOf = (p: IStoreProduct) => (p.variant_option.startsWith('Colour') ? [...new Set(p.variants.map((v) => v.option_label.split(' / ')[0].trim()).filter(Boolean))] : []);

const FACETS: { name: string; slug: string; labelsOf: (p: IStoreProduct) => string[] }[] = [
  { name: 'Product type', slug: 'product-type', labelsOf: (p) => labelsFrom(TYPES, p.store.slug) },
  { name: 'Age', slug: 'age', labelsOf: (p) => labelsFrom(AGES, p.store.slug) },
  { name: 'Colour', slug: 'colour', labelsOf: coloursOf },
];

/**
 * The filters over the shelf, and which of them each product answers to. Only
 * for a store that has set up no filters of its own; the operator edits both
 * afterwards, under Filters and on each product.
 */
export async function seedFacets() {
  if (await StoreFacetModel.exists({})) return;
  const products = await StoreProductModel.find({ status: 'PUBLISHED' }).lean<IStoreProduct[]>();
  const used = FACETS.map((facet) => ({ ...facet, labels: [...new Set(products.flatMap(facet.labelsOf))] })).filter((facet) => facet.labels.length > 0);
  const made = await StoreFacetModel.create(used.map(({ name, slug, labels }, sort_order) => ({ name, slug, sort_order, options: labels.map((label) => ({ label, slug: slugify(label) })) })));
  const writes = products.flatMap((product) => {
    const facet_values = used.map((facet, index) => ({ facet_id: made[index]._id, values: facet.labelsOf(product).map(slugify) })).filter((f) => f.values.length > 0);
    return facet_values.length ? [{ updateOne: { filter: { _id: product._id }, update: { $set: { 'store.facet_values': facet_values } } } }] : [];
  });
  if (writes.length) await StoreProductModel.bulkWrite(writes);
}
