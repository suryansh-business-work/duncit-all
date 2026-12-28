import { Types } from 'mongoose';
import { storeAdminMerchService } from '../../store.admin.merch.service';
import { facetValuesOf } from '../../store.admin.products.service';
import { storeCatalogService } from '../../store.catalog.service';
import { seedPetFacets } from '../../store.homeDesign.facets';
import { storeStorefrontService } from '../../store.storefront.service';
import { StoreBreedModel } from '../../storeBreed.model';
import { StoreProductModel } from '../../storeProduct.model';
import { StoreFacetModel, StorePetTypeModel } from '../../storeTaxonomy.model';

/** Filters by breed, breed size, life stage, colour and size: what each matches and counts, and the menus they fill. */

let seq = 0;
const product = (slug: string, over: Record<string, unknown> = {}, store: Record<string, unknown> = {}) =>
  StoreProductModel.create({ product_name: slug, sku: `PF-${++seq}`, unit_cost: 100, inventory_count: 5, status: 'PUBLISHED', store: { slug, ...store }, ...over });
const versions = (...labels: string[]) => labels.map((option_label) => ({ option_label, sku: `V-${++seq}`, unit_cost: 300, inventory_count: 3 }));

async function shelf() {
  const [dogs, cats] = await StorePetTypeModel.create([{ name: 'Dogs', slug: 'dogs' }, { name: 'Cats', slug: 'cats', sort_order: 1 }]);
  await StoreBreedModel.create([
    { name: 'Labrador', slug: 'labrador', pet: 'DOG', image_url: 'https://img.test/lab.jpg' },
    { name: 'Pug', slug: 'pug', pet: 'DOG', sort_order: 1 },
    { name: 'Persian', slug: 'persian', pet: 'CAT', image_url: 'https://img.test/persian.jpg' },
    { name: 'Gone', slug: 'gone', pet: 'DOG', is_active: false },
  ]);
  await StoreFacetModel.create([{ name: 'Age', slug: 'age', options: [{ label: 'Puppy', slug: 'puppy' }] }, { name: 'Product type', slug: 'product-type', options: [{ label: 'Toys', slug: 'toys' }] }, { name: 'Colour', slug: 'colour', options: [{ label: 'Red', slug: 'red' }] }]);
  await product('all-dogs-food', {}, { pet_type_ids: [dogs._id] });
  await product('cat-food', {}, { pet_type_ids: [cats._id] });
  await product('coat', { variant_option: 'Colour / Size', variants: versions('Red / S', 'Red / M', 'Mustard / S') }, { pet_type_ids: [dogs._id] });
  await seedPetFacets();
  const facet = async (slug: string) => (await StoreFacetModel.findOne({ slug }).lean())!;
  await product('pug-food', {}, { pet_type_ids: [dogs._id], facet_values: [{ facet_id: (await facet('breed'))._id, values: ['pug'] }, { facet_id: (await facet('age'))._id, values: ['puppy'] }] });
  return { dogs, cats, facet };
}
const search = storeCatalogService.search;
const slugs = async (facet: string, ...values: string[]) => (await search({ facets: [{ facet, values }] })).items.map((i) => i.slug).sort();
const counts = async (facet: string, pet_type?: string) => (await search({ pet_type })).facets.find((f) => f.slug === facet)?.options.map((o) => [o.slug, o.count]);

describe('filters for the pet itself', () => {
  it('adds none to a store without filters', async () => {
    await seedPetFacets();
    expect(await StoreFacetModel.countDocuments()).toBe(0);
  });

  it('adds breed, breed size and sizes, and life stages to the age filter, once', async () => {
    const { facet, dogs } = await shelf();
    await seedPetFacets();
    expect((await StoreFacetModel.find({}).sort({ sort_order: 1 }).lean()).map((f) => f.slug).sort()).toEqual(['age', 'breed', 'breed-size', 'colour', 'product-type', 'size']);
    expect((await facet('age')).options.map((o) => o.label)).toEqual(['Puppy', 'Newborn (milk)', 'Kitten', 'Adult', 'Senior']);
    expect((await facet('product-type')).options.map((o) => o.slug)).toEqual(['toys', 'milk-and-starter-food']);
    expect((await facet('breed-size')).pet_type_ids).toEqual([dogs._id]);
    // Read off the versions of the coat, the filter growing to hold them.
    expect((await facet('colour')).options.map((o) => o.slug)).toEqual(['red', 'mustard']);
    expect(await slugs('size', 'm')).toEqual(['coat']);
  });

  it('leaves breed size for every pet where there are no dogs', async () => {
    await StoreFacetModel.create({ name: 'Diet', slug: 'diet', options: [{ label: 'Veg', slug: 'veg' }] });
    await seedPetFacets();
    expect((await StoreFacetModel.findOne({ slug: 'breed-size' }).lean())?.pet_type_ids).toEqual([]);
  });

  it('matches a product made for the breed, and one for every breed of that pet', async () => {
    await shelf();
    expect(await slugs('breed', 'pug')).toEqual(['all-dogs-food', 'coat', 'pug-food']);
    expect(await slugs('breed', 'labrador')).toEqual(['all-dogs-food', 'coat']);
    expect(await slugs('breed', 'persian')).toEqual(['cat-food']);
    expect(await slugs('breed', 'unknown')).toEqual([]);
    expect(await slugs('age', 'puppy')).toEqual(['pug-food']);
    expect(await counts('breed')).toEqual([['labrador', 2], ['persian', 1], ['pug', 3]]);
    expect(await counts('breed', 'cats')).toEqual([['persian', 1]]);
    expect(await counts('breed-size', 'cats')).toBeUndefined();
  });

  it('matches everything left blank when the filter is for every pet', async () => {
    await StoreFacetModel.create({ name: 'Diet', slug: 'diet', blank_suits_all: true, options: [{ label: 'Veg', slug: 'veg' }] });
    await product('bare');
    await product('nowhere', { store: { slug: 'nowhere' } });
    expect(await slugs('diet', 'veg')).toEqual(['bare', 'nowhere']);
    expect(await counts('diet')).toEqual([['veg', 2]]);
  });

  it('names the breed on the product’s own page, and copes with a product filed under no pet at all', async () => {
    await shelf();
    expect((await storeCatalogService.productBySlug('pug-food'))?.facets).toEqual([{ name: 'Breed', values: ['Pug'] }, { name: 'Age', values: ['Puppy'] }]);
    const loose = await product('loose');
    await StoreProductModel.collection.updateOne({ _id: loose._id }, { $unset: { 'store.pet_type_ids': 1 } });
    expect(await counts('breed')).toEqual([['labrador', 2], ['persian', 1], ['pug', 3]]);
  });

  it('fills each pet’s menu with what leads somewhere', async () => {
    const { dogs, cats } = await shelf();
    await StorePetTypeModel.create({ name: 'Fish', slug: 'fish', sort_order: 2 });
    const [dogMenu, catMenu, fishMenu] = (await storeStorefrontService.navigation()).pet_menus;
    expect(dogMenu).toMatchObject({ pet_type_id: String(dogs._id), breed_facet: 'breed', breeds: [{ name: 'Labrador', slug: 'labrador' }] });
    expect(dogMenu.groups.map((g) => [g.facet, g.options.length])).toEqual([['age', 1], ['breed-size', 4]]);
    expect(catMenu).toMatchObject({ pet_type_id: String(cats._id), groups: [], breeds: [{ slug: 'persian' }] });
    expect(fishMenu).toMatchObject({ groups: [], breeds: [] });
  });

  it('has no breeds in a menu while no filter is for them', async () => {
    await StorePetTypeModel.create({ name: 'Dogs', slug: 'dogs' });
    expect((await storeStorefrontService.navigation()).pet_menus).toMatchObject([{ breed_facet: '', breeds: [], groups: [] }]);
  });
});

describe('a product’s filter values', () => {
  it('takes a listed breed but never makes one up, and reads colours itself', async () => {
    const { facet } = await shelf();
    const [breed, age, colour] = [await facet('breed'), await facet('age'), await facet('colour')];
    const coat = { variant_option: 'Colour', variants: versions('Teal') as never };
    const values = await facetValuesOf(coat, [
      { facet_id: String(breed._id), values: ['Pug', 'Dragon'] },
      { facet_id: String(age._id), values: ['Junior', '!!'] },
      { facet_id: String(colour._id), values: ['red'] },
      { facet_id: new Types.ObjectId().toHexString(), values: ['x'] },
    ]);
    const bySlug = Object.fromEntries(values.map((v) => [String(v.facet_id), v.values]));
    expect(bySlug).toEqual({ [String(breed._id)]: ['pug'], [String(age._id)]: ['junior'], [String(colour._id)]: ['teal'] });
    expect((await facet('age')).options.map((o) => o.slug)).toContain('junior');
    expect((await facet('breed')).options).toEqual([]);
    expect(await facetValuesOf({ variant_option: '', variants: [] as never }, null)).toEqual([]);
  });
});

describe('where a filter’s options come from', () => {
  it('reads a filter saved before it could say as one with typed options, for every pet', async () => {
    await StoreFacetModel.collection.insertOne({ name: 'Flavour', slug: 'flavour', options: [{ label: 'Fish', slug: 'fish' }], is_active: true } as never);
    expect((await storeAdminMerchService.facets())[0]).toMatchObject({ source: 'OPTIONS', blank_suits_all: false, pet_type_ids: [], options: [{ slug: 'fish' }] });
  });

  it('lists the breeds for a breed filter, needs no options for it, and keeps what an older console does not send', async () => {
    await StoreBreedModel.create({ name: 'Pug', slug: 'pug', pet: 'DOG' });
    const pet = await storeAdminMerchService.savePetType(null, { name: 'Dogs', slug: 'dogs' });
    const breed = await storeAdminMerchService.saveFacet(null, { name: 'Breed', source: 'BREEDS', blank_suits_all: true, pet_type_ids: [pet.id] });
    expect(breed).toMatchObject({ source: 'BREEDS', blank_suits_all: true, pet_type_ids: [pet.id], options: [{ label: 'Pug', slug: 'pug' }] });
    const renamed = await storeAdminMerchService.saveFacet(breed.id, { name: 'Your breed', options: [{ label: 'Typed' }] });
    expect(renamed).toMatchObject({ name: 'Your breed', source: 'BREEDS', blank_suits_all: true, pet_type_ids: [pet.id], options: [{ slug: 'pug' }] });
    expect((await storeAdminMerchService.facets())[0].options).toEqual([{ label: 'Pug', slug: 'pug' }]);
    await expect(storeAdminMerchService.saveFacet(null, { name: 'X', source: 'MADE_UP' })).rejects.toThrow('Add at least one option');
  });
});
