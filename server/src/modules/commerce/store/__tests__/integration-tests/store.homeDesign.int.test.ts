import { Types } from 'mongoose';
import { ClubModel } from '@modules/clubs/club/club.model';
import { migrateHomeDesign } from '../../store.homeDesign.migration';
import { StoreHomeSectionModel } from '../../storeMerch.model';
import { StoreProductModel } from '../../storeProduct.model';
import { StoreSettingsModel, getStoreSettings } from '../../storeSettings.model';
import { StorePetTypeModel } from '../../storeTaxonomy.model';

/**
 * The one-time layout of the home page for the store's new design. What it must
 * never do: delete a band an operator made, run twice, or point at a product the
 * store does not have.
 */

let skuSeq = 0;
const seedProduct = (slug: string) =>
  StoreProductModel.create({ product_name: slug, sku: `D-${++skuSeq}`, unit_cost: 499, inventory_count: 5, status: 'PUBLISHED', store: { slug } });

const bands = () => StoreHomeSectionModel.find({ page: 'HOME' }).sort({ sort_order: 1 }).lean();
const kinds = async (filter: Record<string, unknown> = { is_active: true }) => (await StoreHomeSectionModel.find(filter).sort({ sort_order: 1 }).lean()).map((s) => s.kind);

describe('migrateHomeDesign', () => {
  it('does nothing in a database that has no store yet', async () => {
    expect(await migrateHomeDesign()).toEqual({ sections_added: 0 });
    expect(await bands()).toEqual([]);
  });

  it('lays out every band, keeps the old ones switched off and a flash sale on', async () => {
    await getStoreSettings();
    const puppy = await seedProduct('dog-food');
    for (const slug of ['duncit-winter-knit-dog-sweater', 'duncit-waterproof-dog-raincoat', 'duncit-feather-teaser-wand-cat-toy']) await seedProduct(slug);
    await StorePetTypeModel.create([
      { name: 'Dogs', slug: 'dogs', sort_order: 0 },
      { name: 'Birds', slug: 'birds', sort_order: 1, image_url: 'https://img.duncit.com/birds.jpg' },
      { name: 'Fish', slug: 'fish', is_active: false },
    ]);
    await ClubModel.collection.insertOne({ _id: new Types.ObjectId(), club_id: 'pawfect-grooming-club' } as never);
    await StoreHomeSectionModel.create([
      { page: 'HOME', kind: 'HERO_SLIDER', title: 'Old hero', sort_order: 0 },
      { page: 'HOME', kind: 'FLASH_SALE', title: 'Sale', sort_order: 1 },
      { page: 'DEALS', kind: 'PAGE_INTRO', title: 'Deals', sort_order: 0 },
    ]);

    expect(await migrateHomeDesign()).toEqual({ sections_added: 6 });

    expect(await kinds({ page: 'HOME', is_active: true })).toEqual(['HERO_SLIDER', 'PET_TYPES', 'PRODUCT_SLIDER', 'PRODUCT_FEATURE', 'PROMO_BANNERS', 'PET_PODS', 'FLASH_SALE']);
    expect((await StoreHomeSectionModel.find({ is_active: false }).lean()).map((s) => s.title)).toEqual(['Old hero']);
    expect(await kinds({ page: 'DEALS', is_active: true })).toEqual(['PAGE_INTRO']);

    const [hero, pets, , feature, promos] = await bands();
    expect(hero.items.map((i) => i.link)).toEqual(['/shop?sort=BESTSELLING', '/p/duncit-winter-knit-dog-sweater']);
    expect(hero.items[0].image_url).toMatch(/^https?:\/\/.+\/store-art\/hero-bestsellers\.jpg$/);
    expect(pets.items.map((i) => [i.title, i.link, i.image_url.split('/').at(-1)])).toEqual([['Dogs', '/pet/dogs', 'dogs.jpg'], ['Birds', '/pet/birds', 'birds.jpg']]);
    expect(feature.product_ids.map(String)).toEqual([String(puppy._id)]);
    expect(promos.items.map((i) => i.link)).toEqual(['/p/duncit-waterproof-dog-raincoat', '/p/duncit-feather-teaser-wand-cat-toy']);
    const settings = await getStoreSettings();
    expect(settings.logo_url).toMatch(/\/store-art\/duncit-wordmark\.svg$/);
    expect(settings.pet_pod_clubs).toEqual(['pawfect-grooming-club']);

    // The next boot leaves whatever the operator has done since alone.
    await StoreHomeSectionModel.deleteOne({ kind: 'PET_PODS' });
    expect(await migrateHomeDesign()).toEqual({ sections_added: 0 });
    expect(await kinds({ kind: 'PET_PODS' })).toEqual([]);
  });

  it('leaves out what the store does not sell, and a club choice already made', async () => {
    await StoreSettingsModel.create({ singleton_key: 'store', pet_pod_clubs: ['dog-walkers'] });
    await migrateHomeDesign();
    expect(await kinds()).toEqual(['HERO_SLIDER', 'PET_TYPES', 'PRODUCT_SLIDER', 'PET_PODS']);
    expect((await bands())[0].items).toHaveLength(1);
    expect((await getStoreSettings()).pet_pod_clubs).toEqual(['dog-walkers']);
  });

  it('gives its claim back when it fails, so the next boot tries again', async () => {
    await StoreSettingsModel.collection.insertOne({ singleton_key: 'store' } as never);
    const broken = jest.spyOn(StorePetTypeModel, 'find').mockImplementationOnce(() => {
      throw new Error('database went away');
    });
    await expect(migrateHomeDesign()).rejects.toThrow('database went away');
    broken.mockRestore();
    expect(await migrateHomeDesign()).toEqual({ sections_added: 4 });
  });
});
