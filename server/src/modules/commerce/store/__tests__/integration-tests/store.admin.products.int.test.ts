import { Types } from 'mongoose';
import { BrandPickupLocationModel } from '@modules/venues/brandPickupLocation/brandPickupLocation.model';
import { publishGaps, storeAdminProductsService } from '../../store.admin.products.service';
import { storeCatalogService } from '../../store.catalog.service';
import { StoreProductModel } from '../../storeProduct.model';
import { StoreBrandModel, StoreCategoryModel, StorePetTypeModel } from '../../storeTaxonomy.model';

/**
 * The Ecomm portal's own catalogue: a product saved as a DRAFT keeps whatever
 * was typed and stays off the store; PUBLISHED puts it on sale only once it can
 * really be sold, and says exactly what is missing when it cannot.
 */

const OPERATOR = new Types.ObjectId().toHexString();

async function seedShelf() {
  const [warehouse, brand, category] = await Promise.all([
    BrandPickupLocationModel.create({
      owner_kind: 'DUNCIT',
      nickname: 'DUN-WH-GZB',
      pincode: '201017',
      city: 'Ghaziabad',
      state: 'Uttar Pradesh',
    }),
    StoreBrandModel.create({ name: 'Drools', slug: 'drools' }),
    StoreCategoryModel.create({ name: 'Dry Food', slug: 'dry-food' }),
  ]);
  return { warehouse, brand, category };
}

const FACTS = {
  seller: 'Test Seller, 1 Test Road, Delhi 110001',
  manufacturer: 'Test Maker, 2 Test Road, Delhi 110001',
  country_of_origin: 'India',
  net_quantity: '3 kg',
  best_before: '12 months from packing',
  customer_care: 'care@example.test',
  return_shipping: 'Paid by the buyer',
};

/** Everything a sellable product needs: price, photo, category, warehouse, brand, packed parcel, HSN, page facts. */
function sellable(shelf: Awaited<ReturnType<typeof seedShelf>>, over: Record<string, unknown> = {}) {
  return {
    product_name: 'Drools Adult Chicken 3 kg',
    brand_id: String(shelf.brand._id),
    images: ['https://ik.imagekit.io/duncit/store/drools-3kg.jpg'],
    price: 849,
    mrp: 999,
    stock: 24,
    warehouse_id: String(shelf.warehouse._id),
    category_ids: [String(shelf.category._id)],
    weight_kg: 3.2,
    length_cm: 40,
    breadth_cm: 28,
    height_cm: 10,
    hsn_code: '2309',
    facts: FACTS,
    ...over,
  };
}

describe('storeAdminProductsService.save — drafts', () => {
  it('saves a draft from just a name, mints a SKU and keeps it off the store', async () => {
    const draft = await storeAdminProductsService.save(OPERATOR, null, { product_name: 'Chew toy' }, 'DRAFT');

    expect(draft.status).toBe('DRAFT');
    expect(draft.sku).toMatch(/^PET-[\dA-F]{6}$/);
    expect(draft.product_name).toBe('Chew toy');
    expect(draft.published_at).toBeNull();
    expect(await StoreProductModel.countDocuments({ status: 'PUBLISHED' })).toBe(0);
  });

  it('refuses a product with no name, whatever the status', async () => {
    await expect(storeAdminProductsService.save(OPERATOR, null, { product_name: '   ' }, 'DRAFT')).rejects.toThrow(
      'Give the product a name'
    );
  });

  it('refuses an unknown status', async () => {
    await expect(
      storeAdminProductsService.save(OPERATOR, null, { product_name: 'Bowl' }, 'LIVE' as never)
    ).rejects.toThrow('Unknown product status');
  });

  it('keeps a typed SKU upper-cased and refuses one another product holds', async () => {
    const first = await storeAdminProductsService.save(OPERATOR, null, { product_name: 'Leash', sku: 'dun-leash-01' }, 'DRAFT');
    expect(first.sku).toBe('DUN-LEASH-01');

    await expect(
      storeAdminProductsService.save(OPERATOR, null, { product_name: 'Other leash', sku: 'DUN-LEASH-01' }, 'DRAFT')
    ).rejects.toThrow('The SKU "DUN-LEASH-01" is already used by another product');
  });

  it('refuses a brand that no longer exists and a warehouse that is not Duncit’s', async () => {
    await expect(
      storeAdminProductsService.save(OPERATOR, null, { product_name: 'Harness', brand_id: new Types.ObjectId().toHexString() }, 'DRAFT')
    ).rejects.toThrow('That brand no longer exists');

    const partner = await BrandPickupLocationModel.create({ owner_kind: 'BRAND', nickname: 'PARTNER-WH', pincode: '110001' });
    await expect(
      storeAdminProductsService.save(OPERATOR, null, { product_name: 'Harness', warehouse_id: String(partner._id) }, 'DRAFT')
    ).rejects.toThrow('Pick one of Duncit’s pickup addresses');

    // A Duncit address that has been switched off is one nothing may ship from.
    const disabled = await BrandPickupLocationModel.create({ owner_kind: 'DUNCIT', nickname: 'DUN-WH-OFF', pincode: '110001', is_active: false });
    await expect(
      storeAdminProductsService.save(OPERATOR, null, { product_name: 'Harness', warehouse_id: String(disabled._id) }, 'DRAFT')
    ).rejects.toThrow('Pick one of Duncit’s pickup addresses');
    expect(await StoreProductModel.countDocuments()).toBe(0);
  });
});

describe('storeAdminProductsService.save — publishing', () => {
  it('names every gap between a draft and the shelf', async () => {
    await expect(storeAdminProductsService.save(OPERATOR, null, { product_name: 'Cat tree' }, 'PUBLISHED')).rejects.toThrow(
      /Before publishing, add a selling price, at least one photo, a category, the pickup address it ships from, a brand, the packaging/
    );
    expect(await StoreProductModel.countDocuments()).toBe(0);
  });

  it('publishes a sellable product: the brand name is copied and the storefront finds it by its slug', async () => {
    const shelf = await seedShelf();
    const product = await storeAdminProductsService.save(OPERATOR, null, sellable(shelf), 'PUBLISHED');

    expect(product.status).toBe('PUBLISHED');
    expect(product.slug).toBe('drools-adult-chicken-3-kg');
    expect(product.brand_name).toBe('Drools');
    expect(product.published_at).not.toBeNull();

    const page = await storeCatalogService.productBySlug('drools-adult-chicken-3-kg');
    expect(page?.title).toBe('Drools Adult Chicken 3 kg');
    expect(page?.price).toBe(849);
    expect(page?.mrp).toBe(999);
    expect(page?.brand?.name).toBe('Drools');
  });

  it('suffixes a clashing URL key it made itself, but refuses a typed one already published', async () => {
    const shelf = await seedShelf();
    await storeAdminProductsService.save(OPERATOR, null, sellable(shelf), 'PUBLISHED');

    const twin = await storeAdminProductsService.save(OPERATOR, null, sellable(shelf, { sku: 'TWIN-1' }), 'PUBLISHED');
    expect(twin.slug).toBe('drools-adult-chicken-3-kg-2');

    await expect(
      storeAdminProductsService.save(OPERATOR, null, sellable(shelf, { sku: 'TWIN-2', slug: 'drools-adult-chicken-3-kg' }), 'PUBLISHED')
    ).rejects.toThrow('The URL key "drools-adult-chicken-3-kg" is already used by a published product');
  });

  it('prices a variant product from its variants and keeps each variant id across saves', async () => {
    const shelf = await seedShelf();
    const input = sellable(shelf, {
      variant_option: 'Size',
      variants: [
        { option_label: '3 kg', price: 849, mrp: 999, stock: 10, weight_kg: 3.2 },
        { option_label: '10 kg', price: 2499, stock: 4, weight_kg: 10.4, length_cm: 60, breadth_cm: 40, height_cm: 15 },
      ],
    });
    const created = await storeAdminProductsService.save(OPERATOR, null, input, 'PUBLISHED');

    expect(created.price).toBe(849);
    expect(created.stock).toBe(14);
    expect(created.variant_option).toBe('Size');
    expect(created.variants.map((v) => v.option_label)).toEqual(['3 kg', '10 kg']);

    const [small, large] = created.variants;
    const edited = await storeAdminProductsService.save(
      OPERATOR,
      created.id,
      {
        ...input,
        variants: [
          { id: small.id, option_label: '3 kg', price: 799, stock: 8, weight_kg: 3.2 },
          { id: large.id, option_label: '10 kg', price: 2499, stock: 4, weight_kg: 10.4 },
        ],
      },
      'PUBLISHED'
    );
    expect(edited.variants.map((v) => v.id)).toEqual([small.id, large.id]);
    expect(edited.price).toBe(799);
    expect(edited.stock).toBe(12);

    const page = await storeCatalogService.productBySlug(created.slug);
    expect(page?.options).toEqual([{ name: 'Size', values: ['3 kg', '10 kg'] }]);
    expect(page?.variants[0].option_values).toEqual([{ name: 'Size', value: '3 kg' }]);
  });

  it('needs the variant option name and a price on every variant before publishing', async () => {
    const shelf = await seedShelf();
    const input = sellable(shelf, { variants: [{ option_label: '', price: 0, stock: 3, weight_kg: 1 }] });
    await expect(storeAdminProductsService.save(OPERATOR, null, input, 'PUBLISHED')).rejects.toThrow(
      /a name and price for every variant, what the variants differ by \(e\.g\. Size\)/
    );
  });

  it('answers not found for a product id that does not exist', async () => {
    const missing = new Types.ObjectId().toHexString();
    await expect(storeAdminProductsService.save(OPERATOR, missing, { product_name: 'Bed' }, 'DRAFT')).rejects.toThrow(
      'Product not found'
    );
    await expect(storeAdminProductsService.get(missing)).rejects.toThrow('Product not found');
  });
});

describe('storeAdminProductsService — product facts', () => {
  it('stops a product that is not live yet, names each missing fact, and lists them for the portal', async () => {
    const shelf = await seedShelf();
    const input = sellable(shelf, { facts: { ...FACTS, seller: ' ', country_of_origin: 'Thailand', best_before: '' } });

    await expect(storeAdminProductsService.save(OPERATOR, null, input, 'PUBLISHED')).rejects.toThrow(
      'Before publishing, add the seller’s name and address, the importer’s name and address, the best before date or shelf life'
    );
    const draft = await storeAdminProductsService.save(OPERATOR, null, input, 'DRAFT');
    expect(draft.facts_missing).toEqual(['seller', 'importer', 'best_before']);
    expect(await storeAdminProductsService.setStatus([draft.id], 'PUBLISHED')).toBe(0);
    expect((await StoreProductModel.findById(draft.id).lean())?.status).toBe('DRAFT');
  });

  it('accepts a shelf life in place of a best before line, and asks for no return cost when it cannot be returned', async () => {
    const shelf = await seedShelf();
    const product = await storeAdminProductsService.save(
      OPERATOR,
      null,
      sellable(shelf, { shelf_life_days: 365, returnable: false, facts: { ...FACTS, best_before: '', return_shipping: '' } }),
      'PUBLISHED'
    );
    expect(product).toMatchObject({ status: 'PUBLISHED', facts_missing: [] });
    const page = await storeCatalogService.productBySlug(product.slug);
    expect(page?.facts).toMatchObject({ seller: FACTS.seller, importer: '', best_before: '', shelf_life_days: 365 });
  });

  it('keeps a product already live on the store and editable while its facts are missing, and flags it', async () => {
    const shelf = await seedShelf();
    const live = await storeAdminProductsService.save(OPERATOR, null, sellable(shelf), 'PUBLISHED');
    // As every product published before the facts existed reads: no facts at all.
    await StoreProductModel.updateOne({ _id: live.id }, { $unset: { 'store.facts': 1 } });

    const row = (await storeAdminProductsService.table(null)).rows[0];
    expect(row.facts_missing).toEqual([
      'seller',
      'manufacturer',
      'country_of_origin',
      'net_quantity',
      'best_before',
      'customer_care',
      'return_shipping',
    ]);
    const edited = await storeAdminProductsService.save(
      OPERATOR,
      live.id,
      sellable(shelf, { stock: 3, facts: undefined }),
      'PUBLISHED'
    );
    expect(edited).toMatchObject({ status: 'PUBLISHED', stock: 3 });
    expect(edited.facts_missing).toHaveLength(7);
    expect(await storeAdminProductsService.setStatus([live.id], 'PUBLISHED')).toBe(1);

    await storeAdminProductsService.setStatus([live.id], 'DRAFT');
    expect(await storeAdminProductsService.setStatus([live.id], 'PUBLISHED')).toBe(0);
  });
});

describe('storeAdminProductsService — sale prices and price history', () => {
  const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

  it('records a price change while live, and counts the percentage from the earlier price, not the MRP', async () => {
    const shelf = await seedShelf();
    const live = await storeAdminProductsService.save(OPERATOR, null, sellable(shelf, { price: 800, mrp: 1600 }), 'PUBLISHED');
    expect(await storeCatalogService.productBySlug(live.slug)).toMatchObject({ price: 800, mrp: 1600, discount_pct: 0, lowest_price_30d: null });

    await storeAdminProductsService.save(OPERATOR, live.id, sellable(shelf, { price: 600, mrp: 1600 }), 'PUBLISHED');
    expect(await storeCatalogService.productBySlug(live.slug)).toMatchObject({ price: 600, mrp: 1600, discount_pct: 25, lowest_price_30d: 800 });
    const doc = await StoreProductModel.findById(live.id).lean();
    expect(doc!.price_trail.log.map((e) => [e.price, e.to === null])).toEqual([[800, false], [600, true]]);
  });

  it('never lets a price typed into a draft become the earlier price', async () => {
    const shelf = await seedShelf();
    const draft = await storeAdminProductsService.save(OPERATOR, null, sellable(shelf, { price: 5000, mrp: 0 }), 'DRAFT');
    await storeAdminProductsService.save(OPERATOR, draft.id, sellable(shelf, { price: 500 }), 'PUBLISHED');
    expect(await storeCatalogService.productBySlug(draft.slug)).toMatchObject({ price: 500, discount_pct: 0, lowest_price_30d: null });
  });

  it('charges a sale price only until it ends, and keeps it when an older portal page saves without it', async () => {
    const shelf = await seedShelf();
    const live = await storeAdminProductsService.save(OPERATOR, null, sellable(shelf), 'PUBLISHED');
    const ends = inDays(2);
    const onSale = await storeAdminProductsService.save(OPERATOR, live.id, sellable(shelf, { sale_price: 679.2, sale_ends_at: ends }), 'PUBLISHED');
    expect(onSale).toMatchObject({ price: 849, sale_price: 679.2, sale_starts_at: null, sale_ends_at: ends });
    expect(await storeCatalogService.productBySlug(live.slug)).toMatchObject({ price: 679.2, discount_pct: 20, lowest_price_30d: 849, sale_ends_at: ends });

    const resaved = await storeAdminProductsService.save(OPERATOR, live.id, sellable(shelf), 'PUBLISHED');
    expect(resaved).toMatchObject({ sale_price: 679.2, sale_ends_at: ends });

    const off = await storeAdminProductsService.save(OPERATOR, live.id, sellable(shelf, { sale_price: 0, sale_ends_at: '' }), 'PUBLISHED');
    expect(off).toMatchObject({ sale_price: 0, sale_ends_at: null });
    expect(await storeCatalogService.productBySlug(live.slug)).toMatchObject({ price: 849, discount_pct: 0, sale_ends_at: null });
  });

  it('prices each variant’s own sale, and keeps a variant’s sale when it is not sent', async () => {
    const shelf = await seedShelf();
    const variant = { option_label: '3 kg', price: 800, stock: 5, weight_kg: 3.2 };
    const input = sellable(shelf, { variant_option: 'Size', sale_price: 5, sale_ends_at: inDays(1), variants: [{ ...variant, sale_price: 600 }] });
    const created = await storeAdminProductsService.save(OPERATOR, null, input, 'PUBLISHED');
    expect(created).toMatchObject({ sale_price: 0 });
    expect(created.variants[0].sale_price).toBe(600);

    const again = await storeAdminProductsService.save(OPERATOR, created.id, { ...input, variants: [{ ...variant, id: created.variants[0].id }] }, 'PUBLISHED');
    expect(again.variants[0].sale_price).toBe(600);
    expect((await storeCatalogService.productBySlug(created.slug))?.price).toBe(600);
  });

  it.each([
    ['The product: the sale price must be below the selling price', { sale_price: 849, sale_ends_at: inDays(1) }],
    ['Say when the sale ends', { sale_price: 500 }],
    ['Say when the sale ends', { sale_price: 500, sale_ends_at: 'soon' }],
    ['The sale must end after it starts', { sale_price: 500, sale_starts_at: inDays(3), sale_ends_at: inDays(1) }],
    ['3 kg: the sale price must be below the selling price', { sale_ends_at: inDays(1), variant_option: 'Size', variants: [{ option_label: '3 kg', price: 100, sale_price: 120, stock: 1, weight_kg: 1 }] }],
  ])('refuses a sale with "%s"', async (message, over) => {
    const shelf = await seedShelf();
    await expect(storeAdminProductsService.save(OPERATOR, null, sellable(shelf, over), 'DRAFT')).rejects.toThrow(message);
    expect(await StoreProductModel.countDocuments()).toBe(0);
  });
});

describe('storeAdminProductsService.setStatus', () => {
  it('publishes the ready products, skips the rest, then drafts and archives them', async () => {
    const shelf = await seedShelf();
    const ready = await storeAdminProductsService.save(OPERATOR, null, sellable(shelf), 'DRAFT');
    const unready = await storeAdminProductsService.save(OPERATOR, null, { product_name: 'Unfinished bowl' }, 'DRAFT');

    expect(await storeAdminProductsService.setStatus([ready.id, unready.id], 'PUBLISHED')).toBe(1);
    const published = await StoreProductModel.findById(ready.id).lean();
    expect(published?.status).toBe('PUBLISHED');
    expect(published?.store.slug).toBe('drools-adult-chicken-3-kg');
    expect(published?.store.listed_at).toBeInstanceOf(Date);
    expect((await StoreProductModel.findById(unready.id).lean())?.status).toBe('DRAFT');

    expect(await storeAdminProductsService.setStatus([ready.id], 'ARCHIVED')).toBe(1);
    expect(await storeCatalogService.productBySlug('drools-adult-chicken-3-kg')).toBeNull();

    expect(await storeAdminProductsService.setStatus([ready.id, unready.id], 'DRAFT')).toBe(2);
  });

  it('refuses an unknown status', async () => {
    await expect(storeAdminProductsService.setStatus([], 'GONE' as never)).rejects.toThrow('Unknown product status');
  });
});

describe('storeAdminProductsService — table, filing and warehouses', () => {
  it('lists every product with its status and flags one with no warehouse', async () => {
    await storeAdminProductsService.save(OPERATOR, null, { product_name: 'Scratcher' }, 'DRAFT');
    const page = await storeAdminProductsService.table(null);

    expect(page.total).toBe(1);
    expect(page.rows[0]).toMatchObject({ product_name: 'Scratcher', status: 'DRAFT', has_warehouse: false, image_url: '' });
  });

  it('files many products under more pet types and categories, never removing any', async () => {
    const shelf = await seedShelf();
    const dogs = await StorePetTypeModel.create({ name: 'Dogs', slug: 'dogs' });
    const product = await storeAdminProductsService.save(OPERATOR, null, sellable(shelf), 'DRAFT');

    expect(await storeAdminProductsService.bulkFile([product.id], [String(dogs._id)], [String(shelf.category._id)])).toBe(1);
    const filed = await storeAdminProductsService.get(product.id);
    expect(filed.pet_type_ids).toEqual([String(dogs._id)]);
    expect(filed.category_ids).toEqual([String(shelf.category._id)]);
  });

  it('offers only Duncit’s own warehouses, the default first', async () => {
    await BrandPickupLocationModel.create({ owner_kind: 'DUNCIT', nickname: 'B-NOIDA', pincode: '201301', city: 'Noida' });
    await BrandPickupLocationModel.create({
      owner_kind: 'DUNCIT',
      nickname: 'A-HOME',
      pincode: '201017',
      city: 'Ghaziabad',
      is_default: true,
      shiprocket_registered: true,
    });
    await BrandPickupLocationModel.create({ owner_kind: 'BRAND', nickname: 'PARTNER', pincode: '110001' });

    const warehouses = await storeAdminProductsService.warehouses();
    expect(warehouses.map((w) => w.nickname)).toEqual(['A-HOME', 'B-NOIDA']);
    expect(warehouses[0]).toMatchObject({ is_default: true, shiprocket_ready: true, pincode: '201017' });
  });
});

describe('publishGaps', () => {
  it('is empty for a product that can be sold', async () => {
    const shelf = await seedShelf();
    const product = await storeAdminProductsService.save(OPERATOR, null, sellable(shelf), 'DRAFT');
    const doc = await StoreProductModel.findById(product.id);
    expect(publishGaps(doc!)).toEqual([]);
  });
});
