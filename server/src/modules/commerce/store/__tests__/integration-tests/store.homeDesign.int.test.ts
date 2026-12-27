import { Types } from 'mongoose';
import * as urlConfigs from '@config/url-configs';
import { ClubModel } from '@modules/clubs/club/club.model';
import { migrateHomeDesign } from '../../store.homeDesign.migration';
import { StoreHomeSectionModel } from '../../storeMerch.model';
import { StoreProductModel } from '../../storeProduct.model';
import { StoreSettingsModel, getStoreSettings } from '../../storeSettings.model';
import { StoreBreedModel } from '../../storeBreed.model';
import { StoreComboModel } from '../../storeCombo.model';
import { StoreBlogModel } from '../../storeBlog.model';
import { StoreFeedbackModel } from '../../storeFeedback.model';
import { StoreCategoryModel } from '../../storeTaxonomy.model';

/**
 * The one-time layout of the home page for the store's new design. What it must
 * never do: delete a band an operator made, run twice, or point at a product the
 * store does not have.
 */

let skuSeq = 0;
const seedProduct = (slug: string, images: string[] = []) =>
  StoreProductModel.create({ product_name: slug, images, sku: `D-${++skuSeq}`, unit_cost: 499, inventory_count: 5, status: 'PUBLISHED', store: { slug } });

const bands = () => StoreHomeSectionModel.find({ page: 'HOME' }).sort({ sort_order: 1 }).lean();
const kinds = async (filter: Record<string, unknown> = { is_active: true }) => (await StoreHomeSectionModel.find(filter).sort({ sort_order: 1 }).lean()).map((s) => s.kind);

describe('migrateHomeDesign', () => {
  it('does nothing in a database that has no store yet', async () => {
    expect(await migrateHomeDesign()).toEqual({ sections_added: 0 });
    expect(await bands()).toEqual([]);
  });

  it('lays out every band, keeps the old ones switched off and a flash sale on', async () => {
    await getStoreSettings();
    const puppy = await seedProduct('dog-food', ['https://img.duncit.com/puppy.jpg']);
    for (const slug of ['duncit-dog-harness', 'duncit-winter-knit-dog-sweater', 'duncit-stainless-steel-pet-bowl', 'duncit-chicken-jerky-dog-treats']) await seedProduct(slug);
    await StoreCategoryModel.create({ name: 'Dog food', slug: 'pet-food' });
    await ClubModel.collection.insertOne({ _id: new Types.ObjectId(), club_id: 'pawfect-grooming-club' } as never);
    await StoreHomeSectionModel.create([
      { page: 'HOME', kind: 'HERO_SLIDER', title: 'Old hero', sort_order: 0 },
      { page: 'HOME', kind: 'FLASH_SALE', title: 'Sale', sort_order: 1 },
      { page: 'DEALS', kind: 'PAGE_INTRO', title: 'Deals', sort_order: 0 },
    ]);
    await StoreBlogModel.create({ title: 'Ours', slug: 'first-week-with-a-cat', content_html: '<p>Kept</p>' });

    expect(await migrateHomeDesign()).toEqual({ sections_added: 8 });

    expect(await kinds({ page: 'HOME', is_active: true })).toEqual([
      'HERO_SLIDER', 'CATEGORY_ICONS', 'PRODUCT_SLIDER', 'COMBOS', 'BREEDS', 'TRUST_BAND', 'BLOG', 'REVIEWS', 'FLASH_SALE',
    ]);
    expect((await StoreHomeSectionModel.find({ is_active: false }).lean()).map((s) => s.title)).toEqual(['Old hero']);
    expect(await kinds({ page: 'DEALS', is_active: true })).toEqual(['PAGE_INTRO']);

    // The bands that tell the store's story are on the About page now.
    expect(await kinds({ page: 'ABOUT', is_active: true })).toEqual(['VIDEO', 'RANGE_SHOWCASE', 'EARN_PROMO', 'FAQS']);

    const [hero, , picks] = await bands();
    expect(hero.items.map((i) => i.link)).toEqual(['/p/duncit-dog-harness', '/p/dog-food', '/breeds']);
    expect(hero.items.map((i) => i.eyebrow)).toEqual(['Walks', 'Meals', 'Breeds']);
    expect(hero.items[1].image_url).toMatch(/^https?:\/\/.+\/store-art\/hero-meal\.webp$/);
    // A cut-out suits both looks, so the dark one is the same file.
    expect(hero.items[1].dark_image_url).toBe(hero.items[1].image_url);
    expect(picks.product_ids).toHaveLength(4);
    expect(String(picks.product_ids[0])).toBe(String(puppy._id));
    const settings = await getStoreSettings();
    expect(settings.logo_url).toMatch(/\/store-art\/duncit-wordmark\.svg$/);
    expect(settings.pet_pod_clubs).toEqual(['pawfect-grooming-club']);

    // The shelf wears the design's pictures in front of the operator's own, which all stay.
    const dressed = await StoreProductModel.findById(puppy._id).lean();
    expect(dressed?.images.map((url) => url.split('/').at(-1))).toEqual(['product-puppy-food.webp', 'puppy.jpg']);
    expect((await StoreCategoryModel.findOne({ slug: 'pet-food' }).lean())?.image_url).toMatch(/range-dog-food\.webp$/);

    // A post whose address is taken is the operator's: it is left as it was.
    const posts = await StoreBlogModel.find({}).lean();
    expect(posts).toHaveLength(4);
    expect(posts.find((post) => post.slug === 'first-week-with-a-cat')?.title).toBe('Ours');

    // The next boot leaves whatever the operator has done since alone.
    await StoreHomeSectionModel.deleteOne({ kind: 'BREEDS' });
    expect(await migrateHomeDesign()).toEqual({ sections_added: 0 });
    expect(await kinds({ kind: 'BREEDS' })).toEqual([]);
  });

  it('leaves out what the store does not sell or offer, and a club choice already made', async () => {
    await StoreSettingsModel.create({ singleton_key: 'store', pet_pod_clubs: ['dog-walkers'], free_shipping_above: 0, returns_enabled: false });
    await migrateHomeDesign();
    expect(await kinds({ page: 'HOME', is_active: true })).toEqual(['HERO_SLIDER', 'CATEGORY_ICONS', 'COMBOS', 'BREEDS', 'TRUST_BAND', 'BLOG', 'REVIEWS']);
    const all = await bands();
    expect(all[0].items.map((i) => i.link)).toEqual(['/shop', '/breeds']);
    expect(all[4].items.map((i) => i.title)).toEqual(['Made by Duncit', 'Tracked orders']);
    expect((await getStoreSettings()).pet_pod_clubs).toEqual(['dog-walkers']);
  });

  it('promises free delivery and returns only while the settings do', async () => {
    await StoreSettingsModel.create({ singleton_key: 'store', free_shipping_above: 499, returns_enabled: true });
    await migrateHomeDesign();
    expect((await bands())[4].items.map((i) => i.title)).toEqual(['Made by Duncit', 'Free delivery', 'Easy returns', 'Tracked orders']);
  });

  it('takes the phone number off the store and out of its pages', async () => {
    await StoreSettingsModel.create({
      singleton_key: 'store',
      support_phone: '+919000000001',
      whatsapp_number: '123',
      about_html: '<p>Write to us or WhatsApp +91 90000 00001.</p>',
      terms_html: '<p>Call 9000000001 or 9000000002.</p>',
    });
    await migrateHomeDesign();
    expect(await getStoreSettings()).toMatchObject({ support_phone: '', whatsapp_number: '', about_html: '<p>Write to us.</p>', terms_html: '<p>Call or 9000000002.</p>' });
  });

  it('starts a store that has never been laid out', async () => {
    await StoreSettingsModel.collection.insertOne({ singleton_key: 'store', whatsapp_number: '+919000000003' } as never);
    expect(await migrateHomeDesign()).toMatchObject({ sections_added: expect.any(Number) });
    expect((await getStoreSettings()).whatsapp_number).toBe('');
  });

  it('keeps a number the operator has set since, and About bands of their own', async () => {
    await StoreSettingsModel.create({ singleton_key: 'store', home_design: 2, whatsapp_number: '+919000000003' });
    await StoreHomeSectionModel.create({ page: 'ABOUT', kind: 'PAGE_INTRO', title: 'Ours' });
    await migrateHomeDesign();
    expect((await getStoreSettings()).whatsapp_number).toBe('+919000000003');
    expect(await kinds({ page: 'ABOUT' })).toEqual(['PAGE_INTRO']);
  });

  it('lists the breeds once, at zero votes, and leaves a list the operator made alone', async () => {
    await getStoreSettings();
    await migrateHomeDesign();
    const breeds = await StoreBreedModel.find({}).lean();
    expect(breeds).toHaveLength(67);
    expect(breeds.every((b) => b.votes === 0 && b.image_url.startsWith('https://'))).toBe(true);
    expect(breeds.filter((b) => b.pet === 'CAT')).toHaveLength(16);
    expect(new Set(breeds.map((b) => b.slug)).size).toBe(67);
    await StoreBreedModel.deleteMany({ name: { $ne: 'Pug' } });
    await StoreSettingsModel.updateOne({}, { $set: { home_design: 2 } });
    await migrateHomeDesign();
    expect(await StoreBreedModel.countDocuments()).toBe(1);
  });

  it('writes example combos from what is on the shelf: live on staging, waiting on production', async () => {
    const env = jest.spyOn(urlConfigs, 'isTestServer');
    await getStoreSettings();
    await StoreProductModel.create({ product_name: 'wand', sku: 'W-1', unit_cost: 199, inventory_count: 5, status: 'PUBLISHED', store: { slug: 'duncit-feather-teaser-wand-cat-toy' }, variant_option: 'Colour', variants: [{ option_label: 'Pink', sku: 'W-P', unit_cost: 199, inventory_count: 5 }] });
    await seedProduct('duncit-sisal-cat-scratching-post');
    for (const testServer of [false, true]) {
      env.mockResolvedValue(testServer);
      await StoreComboModel.deleteMany({});
      await StoreSettingsModel.updateOne({}, { $set: { home_design: 2 } });
      await migrateHomeDesign();
      const combos = await StoreComboModel.find({}).lean();
      expect(combos.map((c) => [c.slug, c.is_active, c.items.length])).toEqual([['cat-playtime', testServer, 2]]);
      expect(combos[0].items[0].variant_id).toMatch(/^[\da-f]{24}$/);
    }
    await StoreSettingsModel.updateOne({}, { $set: { home_design: 2 } });
    await migrateHomeDesign();
    expect(await StoreComboModel.countDocuments()).toBe(1);
    env.mockRestore();
  });

  it('gives a staging store sample reviews once, and a production one none', async () => {
    const env = jest.spyOn(urlConfigs, 'isTestServer');
    await getStoreSettings();
    env.mockResolvedValue(false);
    await migrateHomeDesign();
    expect(await StoreFeedbackModel.countDocuments()).toBe(0);

    env.mockResolvedValue(true);
    await StoreSettingsModel.updateOne({}, { $set: { home_design: 0 } });
    await migrateHomeDesign();
    const samples = await StoreFeedbackModel.find({}).lean();
    expect(samples).toHaveLength(4);
    expect(new Set(samples.map((sample) => sample.source))).toEqual(new Set(['SAMPLE']));

    await StoreSettingsModel.updateOne({}, { $set: { home_design: 0 } });
    await migrateHomeDesign();
    expect(await StoreFeedbackModel.countDocuments()).toBe(4);
    env.mockRestore();
  });

  it('gives its claim back when it fails, so the next boot tries again', async () => {
    await StoreSettingsModel.collection.insertOne({ singleton_key: 'store' } as never);
    const broken = jest.spyOn(StoreProductModel, 'find').mockImplementationOnce(() => {
      throw new Error('database went away');
    });
    await expect(migrateHomeDesign()).rejects.toThrow('database went away');
    broken.mockRestore();
    expect(await migrateHomeDesign()).toEqual({ sections_added: 7 });
  });
});
