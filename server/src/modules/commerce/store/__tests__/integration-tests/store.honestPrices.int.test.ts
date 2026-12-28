import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { migratePriceHistory } from '../../store.migration';
import { lowestBefore, nextPriceTrail, referencePrice, saleIsLive, type IStorePriceEntry } from '../../store.priceHistory';
import { recordStorePolicyWording } from '../../store.policyVersions';
import { storeAdminMerchService } from '../../store.admin.merch.service';
import { storeAdminProductsService } from '../../store.admin.products.service';
import { unitPriceOf } from '../../store.product';
import { bestsellerIds, cardsFor, storeCatalogService } from '../../store.catalog.service';
import { StoreHomeSectionModel } from '../../storeMerch.model';
import { StorePolicyVersionModel } from '../../storePolicyVersion.model';
import { StoreProductModel } from '../../storeProduct.model';

/**
 * What the store may claim about a price: a percentage only against what the
 * product really sold at in the 30 days before, a sale price only until the
 * server's clock passes its end, a "best seller" only from units sold. The
 * shelf's database query and the product card must always say the same thing.
 */

const DAY = 86_400_000;
const now = new Date('2026-12-20T10:00:00Z');
const at = (days: number) => new Date(now.getTime() + days * DAY);
const NONE = { starts_at: null, ends_at: null };
const entry = (price: number, from: number, to: number | null, sale = false): IStorePriceEntry => ({
  price,
  from: at(from),
  to: to === null ? null : at(to),
  sale,
});
const trailOf = (log: IStorePriceEntry[]) => ({ log, since: null, ref: 0, sale_since: null, sale_ref: 0 });

describe('price history', () => {
  it('finds the lowest price of the 30 days before a moment, and only of those', () => {
    const log = [entry(50, -90, -31), entry(90, -31, -10), entry(120, -10, null)];
    expect(lowestBefore(log, now)).toBe(90);
    expect(lowestBefore(log, at(25))).toBe(120);
    expect(lowestBefore([], now)).toBe(0);
    expect(lowestBefore([entry(10, 0, null)], now)).toBe(0);
  });

  const save = (over: Partial<Parameters<typeof nextPriceTrail>[0]>) =>
    nextPriceTrail({ before: null, wasSelling: false, selling: true, unit_cost: 100, sale_price: 0, window: NONE, now, ...over });

  it('starts a history on the first day on sale, with nothing to compare against', () => {
    expect(save({})).toMatchObject({ log: [entry(100, 0, null)], since: now, ref: 0, sale_since: null, sale_ref: 0 });
    expect(save({ selling: false })).toMatchObject({ log: [], since: null, ref: 0 });
    expect(save({ unit_cost: 0 }).log).toEqual([]);
  });

  it('knows an older product’s price only from today, so its first change claims nothing', () => {
    const next = save({ before: { unit_cost: 200 }, wasSelling: true });
    expect(next.log.map((e) => e.price)).toEqual([200, 100]);
    expect(next.ref).toBe(0);
  });

  it('changes nothing when the same price is saved again', () => {
    const before = { unit_cost: 100, price_trail: trailOf([entry(150, -20, -5), entry(100, -5, null)]) };
    const next = save({ before, wasSelling: true });
    expect(next).toMatchObject({ log: before.price_trail.log, since: at(-5), ref: 150 });
  });

  it('closes the price when the product leaves the store', () => {
    const next = save({ before: { unit_cost: 100, price_trail: trailOf([entry(100, -5, null)]) }, wasSelling: true, selling: false });
    expect(next).toMatchObject({ log: [entry(100, -5, 0)], since: null, ref: 0 });
  });

  it('plans a sale ahead, and re-plans it without leaving a trace of the first plan', () => {
    const before = { unit_cost: 100, price_trail: trailOf([entry(100, -40, null), entry(60, 5, 9, true)]) };
    const next = save({ before, wasSelling: true, sale_price: 70, window: { starts_at: at(2), ends_at: at(4) } });
    expect(next.log).toEqual([entry(100, -40, null), entry(70, 2, 4, true)]);
    expect(next).toMatchObject({ sale_since: at(2), sale_ref: 100 });
  });

  it('extends a running sale from its first day, and cuts one that is changed or removed short', () => {
    const before = { unit_cost: 100, sale_price: 70, price_trail: trailOf([entry(100, -40, null), entry(70, -3, 1, true)]) };
    const longer = save({ before, wasSelling: true, sale_price: 70, window: { starts_at: at(-3), ends_at: at(6) } });
    expect(longer.log.at(-1)).toEqual(entry(70, -3, 6, true));
    expect(longer).toMatchObject({ sale_since: at(-3), sale_ref: 100 });

    const deeper = save({ before, wasSelling: true, sale_price: 50, window: { starts_at: null, ends_at: at(6) } });
    expect(deeper.log.slice(1)).toEqual([entry(70, -3, 0, true), entry(50, 0, 6, true)]);
    expect(deeper.sale_ref).toBe(70);

    const removed = save({ before, wasSelling: true });
    expect(removed.log.at(-1)).toEqual(entry(70, -3, 0, true));
    // Back at 100 after selling at 70: the lowest is 70, so 100 can claim nothing.
    expect(removed).toMatchObject({ since: now, ref: 70, sale_since: null });
  });

  it('charges the sale price only inside its window, and only when it is lower', () => {
    const unit = { unit_cost: 100, sale_price: 70 };
    expect(saleIsLive(unit, { starts_at: at(-1), ends_at: at(1) }, now)).toBe(true);
    expect(saleIsLive(unit, { starts_at: null, ends_at: at(1) }, now)).toBe(true);
    expect(saleIsLive(unit, { starts_at: at(1), ends_at: at(2) }, now)).toBe(false);
    expect(saleIsLive(unit, { starts_at: at(-2), ends_at: now }, now)).toBe(false);
    expect(saleIsLive(unit, NONE, now)).toBe(false);
    expect(saleIsLive({ unit_cost: 100, sale_price: 100 }, { starts_at: null, ends_at: at(1) }, now)).toBe(false);
    expect(saleIsLive({ unit_cost: 100 }, { starts_at: null, ends_at: at(1) }, now)).toBe(false);
  });

  it('has no price to compare against when none is known, when it is old, or after a sale has run', () => {
    const trail = { log: [], since: at(-3), ref: 150, sale_since: null as Date | null, sale_ref: 0 };
    const unit = { unit_cost: 100, price_trail: trail };
    expect(referencePrice(unit, false, now)).toBe(150);
    expect(referencePrice({ unit_cost: 100 }, false, now)).toBeNull();
    expect(referencePrice({ ...unit, price_trail: { ...trail, ref: 0 } }, false, now)).toBeNull();
    expect(referencePrice(unit, false, at(28))).toBeNull();
    expect(referencePrice(unit, true, now)).toBeNull();
    const ran = { ...trail, sale_since: at(-2), sale_ref: 150 };
    expect(referencePrice({ ...unit, price_trail: ran }, false, now)).toBeNull();
    expect(referencePrice({ ...unit, price_trail: ran }, true, now)).toBe(150);
    expect(referencePrice({ ...unit, price_trail: { ...ran, sale_since: at(1) } }, false, now)).toBe(150);
  });
});

let seq = 0;
const seed = (over: Record<string, unknown> = {}, store: Record<string, unknown> = {}) => {
  seq += 1;
  return StoreProductModel.create({
    product_name: `P${seq}`,
    sku: `HP-${seq}`,
    unit_cost: 100,
    inventory_count: 5,
    status: 'PUBLISHED',
    ...over,
    store: { slug: `hp-${seq}`, ...store },
  });
};
const from = (days: number) => new Date(Date.now() + days * DAY);
const names = (page: { items: { title: string }[] }) => page.items.map((i) => i.title);

describe('the shelf and the card say the same thing', () => {
  it('sorts and filters by the same percentage each card prints, never by the MRP', async () => {
    await seed({ product_name: 'MRP only' }, { mrp: 1000 });
    await seed({ product_name: 'Reduced', price_trail: { since: from(-2), ref: 125 } }, { mrp: 130 });
    await seed({ product_name: 'Old reduction', price_trail: { since: from(-45), ref: 200 } });
    await seed({ product_name: 'After a sale', price_trail: { since: from(-9), ref: 200, sale_since: from(-5), sale_ref: 200 }, sale_price: 50, sale_ends_at: from(-1) });
    await seed({ product_name: 'On sale', sale_price: 60, sale_ends_at: from(1), price_trail: { since: from(-90), sale_since: from(-1), sale_ref: 100 } });
    await seed({
      product_name: 'By size',
      variant_option: 'Size',
      variants: [
        { option_label: 'S', unit_cost: 40, inventory_count: 0, price_trail: { since: from(-1), ref: 80 } },
        { option_label: 'M', unit_cost: 90, inventory_count: 3, price_trail: { since: from(-1), ref: 100 } },
        { option_label: 'L', unit_cost: 95, inventory_count: 3 },
      ],
    });

    const all = await storeCatalogService.search({ sort: 'DISCOUNT' });
    expect(all.items.map((i) => [i.title, i.price, i.discount_pct]).slice(0, 3)).toEqual([
      ['On sale', 60, 40],
      ['Reduced', 100, 20],
      ['By size', 90, 10],
    ]);
    expect(all.items.slice(3).every((i) => i.discount_pct === 0)).toBe(true);
    expect(all.items.find((i) => i.title === 'MRP only')).toMatchObject({ mrp: 1000, lowest_price_30d: null });

    expect(names(await storeCatalogService.search({ on_sale: true })).sort()).toEqual(['By size', 'On sale', 'Reduced']);
    expect(names(await storeCatalogService.search({ min_discount_pct: 20, sort: 'DISCOUNT' }))).toEqual(['On sale', 'Reduced']);
    expect(names(await storeCatalogService.search({ sort: 'PRICE_ASC', max_price: 60 }))).toEqual(['By size', 'On sale']);
  });

  it('leads a sold-out product’s card with its cheapest option', async () => {
    await seed({ inventory_count: 0, variant_option: 'Size', variants: [{ option_label: 'L', unit_cost: 95 }, { option_label: 'S', unit_cost: 40, price_trail: { since: from(-1), ref: 80 } }] });
    const page = await storeCatalogService.search({ on_sale: true });
    expect(page.items[0]).toMatchObject({ price: 40, discount_pct: 50 });
  });
});

describe('a flash sale’s shelf', () => {
  it('lists only products whose own sale ends with the section, and nothing once it has ended', async () => {
    const ends = from(2);
    await seed({ product_name: 'In it', sale_price: 60, sale_ends_at: ends });
    await seed({ product_name: 'Later end', sale_price: 60, sale_ends_at: from(9) });
    await seed({ product_name: 'Not begun', sale_price: 60, sale_starts_at: from(1), sale_ends_at: ends });
    await seed({ product_name: 'No sale' }, { mrp: 500 });
    const section = await StoreHomeSectionModel.create({ kind: 'FLASH_SALE', starts_at: from(-1), ends_at: ends });
    const flash_sale = String(section._id);

    expect(names(await storeCatalogService.search({ flash_sale }))).toEqual(['In it']);

    await StoreHomeSectionModel.updateOne({ _id: section._id }, { $set: { ends_at: null } });
    expect(names(await storeCatalogService.search({ flash_sale })).sort()).toEqual(['In it', 'Later end']);

    await StoreHomeSectionModel.updateOne({ _id: section._id }, { $set: { ends_at: from(-1) } });
    expect((await storeCatalogService.search({ flash_sale })).total).toBe(0);
    expect((await storeCatalogService.search({ flash_sale: new Types.ObjectId().toHexString() })).total).toBe(0);
  });
});

describe('best sellers', () => {
  it('come from units sold: the top fifth of the shelf, with a real number sold, whatever was typed', async () => {
    const top = await seed({}, { sold_count: 40 });
    const second = await seed({}, { sold_count: 39, badge: 'Bestseller' });
    for (let i = 0; i < 3; i += 1) await seed();
    expect([...(await bestsellerIds())]).toEqual([String(top._id)]);
    const [a, b] = await cardsFor([top.toObject(), second.toObject()]);
    expect(a).toMatchObject({ is_bestseller: true, badge: '' });
    expect(b).toMatchObject({ is_bestseller: false, badge: '' });
    expect(await storeCatalogService.productBySlug(top.store.slug)).toMatchObject({ is_bestseller: true });
  });

  it('are none while too few units have sold, or the shelf is empty', async () => {
    expect((await bestsellerIds()).size).toBe(0);
    await seed({}, { sold_count: 4 });
    expect((await bestsellerIds()).size).toBe(0);
  });
});

describe('a product stored before sale prices existed', () => {
  it('is sold, listed and edited at its own price', async () => {
    const old = await seed({ variants: [{ option_label: 'S', unit_cost: 40 }] });
    const gone = { sale_price: '', sale_starts_at: '', sale_ends_at: '', price_trail: '', 'variants.0.sale_price': '', 'variants.0.price_trail': '' };
    await StoreProductModel.collection.updateOne({ _id: old._id }, { $unset: gone });
    expect(await storeCatalogService.productBySlug(old.store.slug)).toMatchObject({ price: 40, discount_pct: 0, sale_ends_at: null });
    const row = (await StoreProductModel.findById(old._id).lean())!;
    expect(unitPriceOf({ ...row, sale_starts_at: undefined, sale_ends_at: undefined }, null)).toMatchObject({ price: 100, lowest_price_30d: null });
    expect(unitPriceOf({ ...row, unit_cost: 0 }, null).price).toBe(0);
    expect(await storeAdminProductsService.get(String(old._id))).toMatchObject({ sale_price: 0, variants: [{ price: 40, sale_price: 0 }] });
  });
});

describe('migratePriceHistory', () => {
  it('starts each live product’s history today, once, and skips drafts', async () => {
    const plain = await seed();
    const sized = await seed({ variants: [{ option_label: 'S', unit_cost: 40 }, { option_label: 'L', unit_cost: 90 }] });
    const draft = await seed({ status: 'DRAFT' });
    // As stored before any of these fields existed.
    await StoreProductModel.collection.updateOne({ _id: plain._id }, { $unset: { price_trail: '', variants: '' } });

    expect(await migratePriceHistory()).toEqual({ price_histories_started: 2 });
    expect(await migratePriceHistory()).toEqual({ price_histories_started: 0 });

    const read = async (id: unknown) => (await StoreProductModel.findById(id).lean())!;
    const after = await read(plain._id);
    expect(after.price_trail.log).toMatchObject([{ price: 100, to: null, sale: false }]);
    expect(after.price_trail.ref).toBe(0);
    expect(after.updated_at).toEqual(plain.updated_at);
    expect((await read(sized._id)).variants.map((v) => v.price_trail.log[0].price)).toEqual([40, 90]);
    expect((await read(draft._id)).price_trail.log).toEqual([]);
  });
});

describe('the record of policy wording', () => {
  const terms = { kind: 'POLICY' as const, slug: 'terms', content: '<p>One</p>' };

  it('keeps each wording once, however often and however concurrently it is recorded', async () => {
    const operator = new Types.ObjectId().toHexString();
    await recordStorePolicyWording([terms], operator);
    await Promise.all(Array.from({ length: 5 }, () => recordStorePolicyWording([terms, { ...terms, content: '<p>Two</p>' }, { ...terms, content: '  ' }])));
    const rows = await StorePolicyVersionModel.find().sort({ content: 1 }).lean();
    expect(rows.map((r) => r.content)).toEqual(['<p>One</p>', '<p>Two</p>']);
    expect(String(rows[0].first_seen_by)).toBe(operator);
    expect(rows[1].first_seen_by).toBeNull();
    expect(rows[0].content_hash).toMatch(/^[\da-f]{64}$/);
  });

  it('counts a wording another request recorded first as done, and reports any other failure', async () => {
    const update = jest.spyOn(StorePolicyVersionModel, 'updateOne');
    update.mockRejectedValueOnce(Object.assign(new Error('dup'), { code: 11000 }));
    await expect(recordStorePolicyWording([terms])).resolves.toBeUndefined();
    update.mockRejectedValueOnce(new Error('database down'));
    await expect(recordStorePolicyWording([terms])).rejects.toThrow('database down');
    update.mockRestore();
  });

  it('is written by the portal: the words before and after a settings or page save, and before a delete', async () => {
    const operator = new Types.ObjectId().toHexString();
    const ctx = { user: { id: operator } } as unknown as GraphQLContext;
    await storeAdminMerchService.saveSettings(ctx, { terms_html: '<p>T1</p>' });
    await StorePolicyVersionModel.deleteMany({});
    await storeAdminMerchService.saveSettings(ctx, { terms_html: '<p>T2</p>' });
    const page = await storeAdminMerchService.savePage(null, { title: 'Privacy', content_html: '<p>P1</p>' }, operator);
    await storeAdminMerchService.savePage(page.id, { title: 'Privacy', content_html: '<p>P2</p>' }, operator);
    await storeAdminMerchService.deletePage(page.id);
    await storeAdminMerchService.deletePage(page.id);

    const rows = await StorePolicyVersionModel.find().sort({ _id: 1 }).lean();
    expect(rows.map((r) => [r.kind, r.slug, r.content, r.first_seen_by ? 'operator' : null])).toEqual([
      ['POLICY', 'terms', '<p>T1</p>', null],
      ['POLICY', 'terms', '<p>T2</p>', 'operator'],
      ['PAGE', 'privacy', '<p>P1</p>', 'operator'],
      ['PAGE', 'privacy', '<p>P2</p>', 'operator'],
    ]);
  });
});
