import { facetValuesOf } from './store.admin.products.service';
import { variantFacetValues } from './store.options';
import { slugify } from './store.shared';
import { StoreFacetModel, StorePetTypeModel, type IStoreFacet, type IStoreFacetOption } from './storeTaxonomy.model';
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

const FACETS: { name: string; slug: string; labelsOf: (p: IStoreProduct) => string[] }[] = [
  { name: 'Product type', slug: 'product-type', labelsOf: (p) => labelsFrom(TYPES, p.store.slug) },
  { name: 'Age', slug: 'age', labelsOf: (p) => labelsFrom(AGES, p.store.slug) },
  { name: 'Colour', slug: 'colour', labelsOf: (p) => variantFacetValues('colour', p.variant_option, p.variants).map((v) => v.label) },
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

/** Life stages a pack is made for, from the milk before weaning on; added to the Age filter, so a product can be given one. */
const LIFE_STAGES = ['Newborn (milk)', 'Puppy', 'Kitten', 'Adult', 'Senior'];
/** By the dog's adult weight, as pet food packs divide them. */
const BREED_SIZES = ['Small (up to 10 kg)', 'Medium (11 to 25 kg)', 'Large (26 to 44 kg)', 'Giant (45 kg and over)'];
const MILK = 'Milk and starter food';

const optionsFor = (labels: readonly string[]): IStoreFacetOption[] => labels.map((label) => ({ label, slug: slugify(label) }));

/** Adds the labels a filter does not offer yet, after its own. */
async function widen(slug: string, labels: readonly string[]) {
  const facet = await StoreFacetModel.findOne({ slug });
  if (!facet) return;
  const known = new Set(facet.options.map((o) => o.slug));
  facet.options.push(...optionsFor(labels).filter((o) => !known.has(o.slug)));
  await facet.save();
}

/**
 * Filters for the pet itself: its breed, how big it grows and its life stage,
 * and the colours and sizes products come in. A filter the operator already
 * has under one of these slugs keeps its name and order.
 */
export async function seedPetFacets() {
  if (!(await StoreFacetModel.exists({}))) return;
  await widen('age', LIFE_STAGES);
  await widen('product-type', [MILK]);
  const dogs = await StorePetTypeModel.findOne({ slug: 'dogs' }).select('_id').lean();
  const after = await StoreFacetModel.countDocuments();
  const added: Pick<IStoreFacet, 'name' | 'slug' | 'source' | 'blank_suits_all' | 'options' | 'pet_type_ids'>[] = [
    { name: 'Breed', slug: 'breed', source: 'BREEDS', blank_suits_all: true, options: [], pet_type_ids: [] },
    { name: 'Breed size', slug: 'breed-size', source: 'OPTIONS', blank_suits_all: true, options: optionsFor(BREED_SIZES), pet_type_ids: dogs ? [dogs._id] : [] },
    { name: 'Size', slug: 'size', source: 'VARIANTS', blank_suits_all: false, options: [], pet_type_ids: [] },
  ];
  for (const [index, { slug, ...facet }] of added.entries()) {
    await StoreFacetModel.updateOne({ slug }, { $setOnInsert: { ...facet, is_active: true, sort_order: after + index } }, { upsert: true });
  }
  await StoreFacetModel.updateOne({ slug: 'colour' }, { $set: { source: 'VARIANTS' } });
  const products = await StoreProductModel.find({}).lean<IStoreProduct[]>();
  for (const product of products) {
    const picked = product.store.facet_values.map((f) => ({ facet_id: String(f.facet_id), values: f.values }));
    await StoreProductModel.updateOne({ _id: product._id }, { $set: { 'store.facet_values': await facetValuesOf(product, picked) } });
  }
}
