import { migrateStoreContent } from '../../store.content.migration';
import { seedFacets } from '../../store.homeDesign.facets';
import { storeCatalogService } from '../../store.catalog.service';
import { StoreBreedModel } from '../../storeBreed.model';
import { StoreHomeSectionModel } from '../../storeMerch.model';
import { StoreComboModel } from '../../storeCombo.model';
import { StoreProductModel } from '../../storeProduct.model';
import { StoreSettingsModel, getStoreSettings } from '../../storeSettings.model';
import { StoreFacetModel, StorePetTypeModel } from '../../storeTaxonomy.model';

/** The batch of breeds, combos and filters added to a store already laid out, and the filters it makes possible. */

let seq = 0;
const product = (slug: string, unit_cost: number, over: Record<string, unknown> = {}, store: Record<string, unknown> = {}) =>
  StoreProductModel.create({ product_name: slug, sku: `F-${++seq}`, unit_cost, inventory_count: 5, status: 'PUBLISHED', store: { slug, ...store }, ...over });
const colours = (...labels: string[]) => ({ variant_option: 'Colour / Size', variants: labels.map((option_label) => ({ option_label, sku: `V-${++seq}`, unit_cost: 300, inventory_count: 3 })) });

describe('migrateStoreContent', () => {
  it('waits for a store', async () => {
    expect(await migrateStoreContent()).toEqual({ batch_added: 0 });
  });

  it('adds what is missing once, and leaves a breed and its votes as they are', async () => {
    await getStoreSettings();
    await StoreBreedModel.create({ name: 'Pug', slug: 'pug', pet: 'DOG', image_url: 'https://img.duncit.com/mine.jpg', votes: 7, sort_order: 0 });
    await product('duncit-waterproof-dog-raincoat', 649);
    await product('duncit-dog-wipes', 179);
    expect(await migrateStoreContent()).toEqual({ batch_added: 2 });
    expect(await StoreBreedModel.countDocuments()).toBe(67);
    expect(await StoreBreedModel.findOne({ slug: 'pug' }).lean()).toMatchObject({ votes: 7, image_url: 'https://img.duncit.com/mine.jpg' });
    const rajapalayam = await StoreBreedModel.findOne({ slug: 'rajapalayam' }).lean();
    expect(rajapalayam).toMatchObject({ votes: 0, is_active: true, pet: 'DOG' });
    expect(rajapalayam?.image_url).toMatch(/^https?:\/\/.+\/store-art\/breed-rajapalayam\.webp$/);
    expect((await StoreComboModel.find({}).lean()).map((c) => c.slug)).toEqual(['rainy-day']);
    await StoreBreedModel.deleteMany({});
    expect(await migrateStoreContent()).toEqual({ batch_added: 0 });
    expect(await StoreBreedModel.countDocuments()).toBe(0);
  });

  it('gives its claim back when it fails, so the next boot tries again', async () => {
    await StoreSettingsModel.collection.insertOne({ singleton_key: 'store' } as never);
    const broken = jest.spyOn(StoreBreedModel, 'bulkWrite').mockRejectedValueOnce(new Error('database went away'));
    await expect(migrateStoreContent()).rejects.toThrow('database went away');
    broken.mockRestore();
    expect(await migrateStoreContent()).toEqual({ batch_added: 2 });
  });
});

describe('the hero’s redrawn slides', () => {
  const ART = 'https://staging.ecomm.duncit.com/store-art';
  const FIRST = [
    { eyebrow: '', title: 'Shivers on winter walks?', subtitle: 'Knit.', cta_label: 'See the sweater', link: '/p/duncit-winter-knit-dog-sweater', image_url: `${ART}/product-sweater.webp`, dark_image_url: `${ART}/product-sweater.webp` },
    { eyebrow: '', title: 'Puppy won’t finish the bowl?', cta_label: 'Shop food', link: '/shop', image_url: `${ART}/hero-food.webp` },
    { eyebrow: 'My name', title: 'Who’s at home with you?', link: '/breeds', image_url: `${ART}/hero-cats.webp` },
    { eyebrow: 'New here', title: 'Mine', link: '/deals', image_url: `${ART}/hero-cats.webp` },
  ];
  const slides = async () => {
    const hero = await StoreHomeSectionModel.findOne({ kind: 'HERO_SLIDER' }).lean();
    return hero?.items.map((i) => [i.eyebrow, i.title, i.link, i.image_url.split('/').pop()]);
  };

  it('replaces the store’s own pictures and leaves an operator’s slide alone', async () => {
    await StoreSettingsModel.updateOne({ singleton_key: 'store' }, { $set: { content_batch: 1 } }, { upsert: true });
    await product('duncit-dog-harness', 899);
    await StoreHomeSectionModel.create({ page: 'HOME', kind: 'HERO_SLIDER', items: FIRST });
    expect(await migrateStoreContent()).toEqual({ batch_added: 2 });
    expect(await slides()).toEqual([
      ['Walks', 'Pulls on every walk?', '/p/duncit-dog-harness', 'hero-harness.webp'],
      ['Meals', 'Puppy won’t finish the bowl?', '/shop', 'hero-meal.webp'],
      ['My name', 'Who’s at home with you?', '/breeds', 'hero-home.webp'],
      ['New here', 'Mine', '/deals', 'hero-cats.webp'],
    ]);
    // The first batch had run already.
    expect(await StoreBreedModel.countDocuments()).toBe(0);
  });

  it('keeps the first slide while the harness is not on sale', async () => {
    await StoreSettingsModel.updateOne({ singleton_key: 'store' }, { $set: { content_batch: 1 } }, { upsert: true });
    await StoreHomeSectionModel.create({ page: 'HOME', kind: 'HERO_SLIDER', items: FIRST.slice(0, 1) });
    await migrateStoreContent();
    expect(await slides()).toEqual([['', 'Shivers on winter walks?', '/p/duncit-winter-knit-dog-sweater', 'product-sweater.webp']]);
  });
});

describe('the shelf’s filters', () => {
  const find = (input: Parameters<typeof storeCatalogService.search>[0]) => storeCatalogService.search(input);
  const options = (page: Awaited<ReturnType<typeof find>>, slug: string) => page.facets.find((f) => f.slug === slug)?.options.map((o) => [o.label, o.count, o.selected]) ?? [];

  async function shelf() {
    const [dogs, cats] = await StorePetTypeModel.create([{ name: 'Dogs', slug: 'dogs' }, { name: 'Cats', slug: 'cats' }]);
    await product('dog-food', 109, {}, { pet_type_ids: [dogs._id] });
    await product('cat-food', 299, {}, { pet_type_ids: [cats._id] });
    await product('duncit-winter-knit-dog-sweater', 499, colours('Maroon / S', 'Maroon / M', 'Grey / S'), { pet_type_ids: [dogs._id] });
    await product('duncit-chew-rope-toy-set', 1299, { variant_option: 'Pack', variants: [{ option_label: 'Two', sku: 'P-2', unit_cost: 1299, inventory_count: 2 }] }, { pet_type_ids: [dogs._id, cats._id] });
    await product('something-new', 50);
    await seedFacets();
  }

  it('reads type, age and colour off what is on the shelf, and leaves an operator’s own filters alone', async () => {
    await shelf();
    const page = await find({});
    expect(options(page, 'product-type')).toEqual([['Dry food', 2, false], ['Clothing', 1, false], ['Toys', 1, false]]);
    expect(options(page, 'age')).toEqual([['Puppy', 1, false], ['Adult', 1, false]]);
    expect(options(page, 'colour')).toEqual([['Maroon', 1, false], ['Grey', 1, false]]);
    await seedFacets();
    expect(await StoreFacetModel.countDocuments()).toBe(3);
  });

  it('adds none to an empty shelf', async () => {
    await product('something-new', 50);
    await seedFacets();
    expect(await StoreFacetModel.countDocuments()).toBe(0);
  });

  it('counts each filter without itself, so a choice can be widened again', async () => {
    await shelf();
    const page = await find({ pet_type: 'dogs', max_price: 600, facets: [{ facet: 'product-type', values: ['clothing'] }] });
    expect(page.items.map((i) => i.slug)).toEqual(['duncit-winter-knit-dog-sweater']);
    expect(page.total).toBe(1);
    // The other types this shopper could still pick, and the whole price range of dog clothing.
    expect(options(page, 'product-type')).toEqual([['Dry food', 1, false], ['Clothing', 1, true]]);
    expect(options(page, 'colour')).toEqual([['Maroon', 1, false], ['Grey', 1, false]]);
    expect(page.pet_types.map((p) => [p.slug, p.count])).toEqual([['dogs', 1]]);
    const cheap = await find({ min_price: 60, max_price: 299 });
    expect(cheap.items.map((i) => i.price).sort((a, b) => a - b)).toEqual([109, 299]);
    expect([cheap.price_min, cheap.price_max]).toEqual([50, 1299]);
    expect((await find({ pet_type: 'dogs' })).pet_types.map((p) => [p.slug, p.count, p.selected])).toEqual([['cats', 2, false], ['dogs', 3, true]]);
  });

  it('matches nothing for a pet or a filter the store does not have', async () => {
    await shelf();
    expect((await find({ pet_type: 'fish' })).total).toBe(0);
    expect((await find({ facets: [{ facet: 'made-up', values: ['x'] }] })).total).toBe(0);
  });

  it('says how many are on sale before anybody asks for only those', async () => {
    await shelf();
    expect((await find({})).on_sale_count).toBe(0);
  });
});
