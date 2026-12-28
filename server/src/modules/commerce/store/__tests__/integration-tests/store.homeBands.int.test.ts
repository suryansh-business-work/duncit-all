import { StoreBlogModel } from '../../storeBlog.model';
import { storeAdminMerchService } from '../../store.admin.merch.service';
import { StoreHomeSectionModel } from '../../storeMerch.model';
import { StoreProductModel } from '../../storeProduct.model';
import { storeStorefrontService } from '../../store.storefront.service';
import { StoreCategoryModel, StorePetTypeModel } from '../../storeTaxonomy.model';

/** The home bands the store fills by itself: tabs, the trust band, round shortcuts, the blog, a film. */

let seq = 0;
const product = (over: Record<string, unknown> = {}, store: Record<string, unknown> = {}) => {
  seq += 1;
  return StoreProductModel.create({ product_name: `Item ${seq}`, sku: `B-${seq}`, unit_cost: 100, inventory_count: 5, status: 'PUBLISHED', ...over, store: { slug: `item-${seq}`, ...store } });
};
const band = async (section: Record<string, unknown>) => {
  await StoreHomeSectionModel.create({ page: 'HOME', ...section });
  return (await storeStorefrontService.home())[0];
};

describe('home bands', () => {
  it('PRODUCT_TABS: new arrivals and bestsellers, each in its own order', async () => {
    await product({}, { sold_count: 9 });
    await product({}, { sold_count: 1 });
    const { tabs } = await band({ kind: 'PRODUCT_TABS', product_limit: 1 });
    expect(tabs.map((tab) => [tab.source, tab.products.map((card) => card.title)])).toEqual([
      ['NEWEST', [`Item ${seq}`]],
      ['BESTSELLING', [`Item ${seq - 1}`]],
    ]);
  });

  it('PRODUCT_TABS: no tab for an empty shelf', async () => {
    expect((await band({ kind: 'PRODUCT_TABS' })).tabs).toEqual([]);
  });

  it('TRUST_BAND: the first two live pets stand at its sides', async () => {
    await StorePetTypeModel.create(['Dogs', 'Cats', 'Birds'].map((name, sort_order) => ({ name, slug: name.toLowerCase(), sort_order })));
    expect((await band({ kind: 'TRUST_BAND', items: [{ title: 'Easy returns' }] })).pet_types.map((pet) => pet.name)).toEqual(['Dogs', 'Cats']);
  });

  it("CATEGORY_ICONS: the operator's own circles, or the categories when there are none", async () => {
    await StoreCategoryModel.create({ name: 'Dog food', slug: 'pet-food' });
    const listed = await band({ kind: 'CATEGORY_ICONS' });
    expect(listed.categories.map((category) => category.name)).toEqual(['Dog food']);
    await StoreHomeSectionModel.deleteMany({});
    const own = await band({ kind: 'CATEGORY_ICONS', items: [{ title: 'Treats', link: '/search?q=treats' }] });
    expect(own.categories).toEqual([]);
    expect(own.items[0]).toMatchObject({ title: 'Treats' });
  });

  it('BLOG: the live posts', async () => {
    await StoreBlogModel.create({ title: 'Walks', slug: 'walks' });
    expect((await band({ kind: 'BLOG' })).posts).toEqual([expect.objectContaining({ slug: 'walks' })]);
  });

  it('REVIEWS: none to show yet', async () => {
    expect((await band({ kind: 'REVIEWS' })).reviews).toEqual([]);
  });

  it('VIDEO: keeps its film and refuses an address that is not a link', async () => {
    const input = { kind: 'VIDEO', items: [{ title: 'Watch', video_url: 'https://media.duncit.com/a.mp4' }] };
    await storeAdminMerchService.saveSection(null, input);
    expect((await storeStorefrontService.home())[0].items[0]).toMatchObject({ video_url: 'https://media.duncit.com/a.mp4', dark_image_url: '' });
    await expect(storeAdminMerchService.saveSection(null, { kind: 'VIDEO', items: [{ video_url: 'javascript:alert(1)' }] })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });
});

describe('a band from before these fields existed', () => {
  it('reads their missing pictures and film as blank, for the shopper and the operator', async () => {
    await StoreHomeSectionModel.collection.insertOne({ page: 'HOME', kind: 'RANGE_SHOWCASE', is_active: true, sort_order: 0, items: [{ title: 'Dog food' }] } as never);
    const blank = { title: 'Dog food', dark_image_url: '', dark_mobile_image_url: '', video_url: '' };
    expect((await storeStorefrontService.home())[0].items[0]).toMatchObject(blank);
    expect((await storeAdminMerchService.sections('HOME'))[0].items[0]).toMatchObject(blank);
  });

  it('draws a card for a product saved without pictures or sizes', async () => {
    await StoreProductModel.collection.insertOne({ product_name: 'Old bowl', sku: 'OLD', status: 'PUBLISHED', unit_cost: 99, inventory_count: 1, store: { slug: 'old-bowl' } } as never);
    expect((await band({ kind: 'PRODUCT_TABS' })).tabs[0].products[0]).toMatchObject({ title: 'Old bowl', image_url: '', hover_image_url: '', options: [] });
  });
});

describe('a shelf card', () => {
  it('leads with the product cover, then the variant’s own photo, and lists its sizes', async () => {
    const size = (label: string, price: number, inventory_count: number) => ({ option_label: label, option_values: [{ name: 'Size', value: label }], sku: `S-${label}`, price, unit_cost: price, mrp: 200, inventory_count, is_active: true, images: [`https://img.duncit.com/${label}.jpg`] });
    await product({ images: ['https://img.duncit.com/cover.jpg'], options: [{ name: 'Size', values: ['S', 'M'] }], variants: [size('S', 100, 3), size('M', 150, 0)] });
    const [card] = (await band({ kind: 'PRODUCT_TABS' })).tabs[0].products;
    expect(card).toMatchObject({ image_url: 'https://img.duncit.com/cover.jpg', hover_image_url: 'https://img.duncit.com/S.jpg' });
    // An MRP is never counted as a discount, and no earlier price is recorded here.
    const undiscounted = { mrp: 200, discount_pct: 0, lowest_price_30d: null, sale_ends_at: null };
    expect(card.options).toEqual([
      { variant_id: expect.any(String), label: 'S', price: 100, ...undiscounted, in_stock: true },
      { variant_id: expect.any(String), label: 'M', price: 150, ...undiscounted, in_stock: false },
    ]);
  });

  it('has nothing to pick without sizes', async () => {
    await product();
    expect((await band({ kind: 'PRODUCT_TABS' })).tabs[0].products[0].options).toEqual([]);
  });
});
