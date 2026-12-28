jest.mock('@modules/commerce/shiprocket/shiprocket.gateway', () => ({
  getServiceability: jest.fn(),
  isShiprocketConfigured: jest.fn().mockResolvedValue(false),
}));

import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { CouponModel } from '@modules/finance/coupon/coupon.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { storeAdminResolvers } from '../../store.admin.resolver';
import { storeAdminCombosService } from '../../store.combos.service';
import { storeCheckoutService } from '../../store.checkout.service';
import { priceStoreCart, resolveStoreLines } from '../../store.pricing';
import { storeOrderService } from '../../store.order.service';
import { storeResolvers } from '../../store.resolver';
import { storeStorefrontService } from '../../store.storefront.service';
import { StoreCartModel } from '../../storeCart.model';
import { StoreHomeSectionModel } from '../../storeMerch.model';
import { StoreProductModel } from '../../storeProduct.model';
import { getStoreSettings } from '../../storeSettings.model';

/** Combos end to end: what an operator may save, what a shopper sees, and what the cart and checkout charge. */

const TOKEN = 'guest-cart-token-000000000001';
const guest = { user: null } as unknown as GraphQLContext;
const operator = { user: { id: new Types.ObjectId().toHexString(), roles: ['ECOMM_STORE_MANAGER'] } } as unknown as GraphQLContext;
const { Query, Mutation } = storeResolvers;

let seq = 0;
const product = (name: string, unit_cost: number, over: Record<string, unknown> = {}) =>
  StoreProductModel.create({ product_name: name, sku: `C-${++seq}`, unit_cost, inventory_count: 10, status: 'PUBLISHED', store: { slug: `c-${seq}` }, ...over });

const input = (items: { product_id: unknown; variant_id?: string; qty?: number }[], over: Record<string, unknown> = {}) => ({
  name: 'Puppy starter',
  offer_type: 'PERCENT',
  offer_value: 10,
  items: items.map((i) => ({ ...i, product_id: String(i.product_id) })),
  ...over,
});
const save = (value: Record<string, unknown>, id?: string) => storeAdminCombosService.save(id, value);

async function starter(over: Record<string, unknown> = {}) {
  const [food, bowl] = [await product('Food', 109), await product('Bowl', 249)];
  return { food, bowl, combo: await save(input([{ product_id: food._id }, { product_id: bowl._id }], over)) };
}

describe('saving a combo', () => {
  it('prices the set from the products and numbers it last', async () => {
    const { combo } = await starter();
    expect(combo).toMatchObject({ slug: 'puppy-starter', items_total: 358, saving: 35, price: 323, available: true, sort_order: 0, is_active: true, allow_coupon: false });
    expect(combo.items.map((i) => [i.name, i.quantity, i.unit_price])).toEqual([['Food', 1, 109], ['Bowl', 1, 249]]);
    const second = await save(input([{ product_id: (await product('Rope', 100))._id, qty: 2 }], { name: 'Two ropes', offer_type: 'FIXED_PRICE', offer_value: 150 }));
    expect(second).toMatchObject({ price: 150, saving: 50, sort_order: 1 });
  });

  it('refuses a set that makes no sense, and saves nothing', async () => {
    const [food, bowl] = [await product('Food', 100), await product('Bowl', 100)];
    const sized = await product('Bag', 100, { variant_option: 'Size', variants: [{ option_label: '1 kg', sku: 'B-1', unit_cost: 100, inventory_count: 5 }] });
    const pair = [{ product_id: food._id }, { product_id: bowl._id }];
    const cases: [Record<string, unknown>, string][] = [
      [input(pair, { name: ' ' }), 'Give the combo a name'],
      [input(pair, { name: 'x'.repeat(101) }), 'name is too long: 100 characters at most'],
      [input(pair, { name: '!!!' }), 'Enter a URL key'],
      [input(pair, { image_url: 'http://a.test/x.jpg' }), 'image_url must be an https:// address'],
      [input(pair, { offer_value: 0 }), 'Enter the offer'],
      [input(pair, { offer_value: 91 }), 'A combo can take at most 90% off'],
      [input(pair, { offer_type: 'FIXED_PRICE', offer_value: 200 }), 'These products cost 200 together: the combo must cost less'],
      [input(pair, { starts_at: 'soon' }), 'starts_at is not a date'],
      [input(pair, { starts_at: '2026-12-31', ends_at: '2026-12-30' }), 'The combo must end after it starts'],
      [input([{ product_id: food._id }]), 'A combo needs at least two products, or two of one'],
      [input([...pair, { product_id: food._id }]), 'A product is in this combo twice'],
      [input([{ product_id: food._id, qty: 11 }]), 'The quantity of Food must be 1 to 10'],
      [input([{ product_id: sized._id }, { product_id: food._id }]), 'Choose the size or colour of Bag'],
      [input([{ product_id: new Types.ObjectId() }, { product_id: food._id }]), 'A product in this combo no longer exists'],
      [input(Array.from({ length: 7 }, () => ({ product_id: food._id }))), 'A combo holds at most 6 products'],
      [input([{ product_id: sized._id, variant_id: 'gone' }, { product_id: food._id }], { offer_type: 'GIFT' }), 'Choose the size or colour of Bag'],
      [input(pair, { offer_type: 'GIFT', offer_value: 95 }), 'A combo can take at most 90% off'],
      [{ name: 'None', offer_type: 'PERCENT', offer_value: 5 }, 'A combo needs at least two products'],
    ];
    for (const [value, message] of cases) await expect(save(value)).rejects.toThrow(message);
    expect(await storeAdminCombosService.list()).toEqual([]);
  });

  it('keeps addresses apart, edits, reorders and deletes', async () => {
    const { combo, food, bowl } = await starter();
    const pair = [{ product_id: food._id }, { product_id: bowl._id }];
    await expect(save(input(pair))).rejects.toThrow('The URL key "puppy-starter" is already used, choose another');
    expect(await save(input(pair, { name: 'New name', slug: 'puppy-starter', is_active: false }), combo.id)).toMatchObject({ id: combo.id, name: 'New name', is_active: false });
    await expect(save(input(pair, { name: 'Lost' }), new Types.ObjectId().toHexString())).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    const other = await save(input(pair, { name: 'Other' }));
    await storeAdminResolvers.Mutation.storeReorderCombos(undefined, { ids: [other.id, combo.id] }, operator);
    expect((await storeAdminResolvers.Query.storeAdminCombos(undefined, {}, operator) as { name: string }[]).map((c) => c.name)).toEqual(['Other', 'New name']);
    await storeAdminResolvers.Mutation.storeDeleteCombo(undefined, { id: other.id }, operator);
    expect(await storeAdminCombosService.list()).toHaveLength(1);
  });

  it('keeps the size in the set, and prices it', async () => {
    const bag = await product('Bag', 100, { variant_option: 'Size', variants: [{ option_label: '1 kg', sku: 'B-1', unit_cost: 150, inventory_count: 5 }] });
    const variant_id = String((bag as unknown as { variants: { _id: unknown }[] }).variants[0]._id);
    const saved = await save(input([{ product_id: bag._id, variant_id, qty: 2 }]));
    expect(saved.items).toEqual([expect.objectContaining({ variant_id, variant_label: '1 kg', quantity: 2 })]);
    expect(saved.items_total).toBe(300);
  });

  it('is for the store’s operators only', async () => {
    const { food, bowl } = await starter();
    const value = input([{ product_id: food._id }, { product_id: bowl._id }], { name: 'Mine' });
    expect(() => storeAdminResolvers.Mutation.storeSaveCombo(undefined, { input: value }, guest)).toThrow();
    const partner = { user: { id: '1', roles: ['ECOMM_MANAGER'] } } as unknown as GraphQLContext;
    expect(() => storeAdminResolvers.Mutation.storeSaveCombo(undefined, { input: value }, partner)).toThrow();
    expect(await storeAdminResolvers.Mutation.storeSaveCombo(undefined, { input: value }, operator)).toMatchObject({ name: 'Mine' });
  });
});

describe('what a shopper sees', () => {
  it('lists live combos whose products are all on the shelf', async () => {
    const { food, bowl } = await starter();
    const gone = await product('Gone', 100);
    const pair = [{ product_id: food._id }, { product_id: bowl._id }];
    await save(input(pair, { name: 'Off', is_active: false }));
    await save(input(pair, { name: 'Later', starts_at: new Date(Date.now() + 86_400_000).toISOString() }));
    await save(input([{ product_id: gone._id }, { product_id: food._id }], { name: 'Broken' }));
    await StoreProductModel.updateOne({ _id: gone._id }, { $set: { status: 'DRAFT' } });
    expect((await Query.storeCombos()).map((c) => c.name)).toEqual(['Puppy starter']);
    await StoreHomeSectionModel.create({ page: 'HOME', kind: 'COMBOS', product_limit: 3 });
    expect((await storeStorefrontService.home())[0].combos.map((c) => c.name)).toEqual(['Puppy starter']);
  });

  it('marks a combo with a sold-out product as not available', async () => {
    const { bowl } = await starter();
    await StoreProductModel.updateOne({ _id: bowl._id }, { $set: { inventory_count: 0 } });
    expect(await Query.storeCombos()).toEqual([expect.objectContaining({ available: false })]);
  });
});

describe('a combo’s own page', () => {
  it('opens by its address while it is live, with every product’s cover picture', async () => {
    const bag = await product('Bag', 100, { images: ['https://img.duncit.com/cover.webp'], variant_option: 'Size', variants: [{ option_label: '1 kg', sku: 'BG-1', unit_cost: 100, inventory_count: 5, images: ['https://img.duncit.com/photo.jpg'] }] });
    const combo = await save(input([{ product_id: bag._id, variant_id: String(bag.variants[0]._id), qty: 2 }]));
    expect(await Query.storeCombo(undefined, { slug: ' Puppy-Starter ' })).toMatchObject({ id: combo.id, items: [{ name: 'Bag', quantity: 2, image_url: 'https://img.duncit.com/cover.webp' }] });
    expect(await storeStorefrontService.sitemap()).toContainEqual({ kind: 'COMBO', slug: 'puppy-starter', updated_at: null });
    expect(await Query.storeCombo(undefined, { slug: 'nothing' })).toBeNull();
    await StoreProductModel.updateOne({ _id: bag._id }, { $set: { status: 'DRAFT' } });
    expect(await Query.storeCombo(undefined, { slug: 'puppy-starter' })).toBeNull();
  });
});

describe('in the cart', () => {
  const add = (comboId: string) => Mutation.storeAddComboToCart(undefined, { cart_token: TOKEN, combo_id: comboId }, guest);
  const remove = (comboId: string) => Mutation.storeRemoveComboFromCart(undefined, { cart_token: TOKEN, combo_id: comboId }, guest);
  const setQty = (product_id: unknown, qty: number) => Mutation.storeSetCartQty(undefined, { cart_token: TOKEN, product_id: String(product_id), qty }, guest);
  const shape = (cart: { lines: { name: string; quantity: number; set_quantity: number }[]; sets: { name: string; quantity: number }[] }) => ({
    lines: cart.lines.map((l) => [l.name, l.quantity, l.set_quantity]),
    sets: cart.sets.map((set) => [set.name, set.quantity]),
  });

  it('keeps a set together: extras come and go, the set’s own units do not', async () => {
    const { combo, food, bowl } = await starter();
    const cart = await add(combo.id);
    expect(cart.sets).toEqual([{ combo_id: combo.id, name: 'Puppy starter', slug: 'puppy-starter', quantity: 1, items: [food, bowl].map((p) => ({ product_id: String(p._id), variant_id: '', quantity: 1, image_url: '' })) }]);
    expect(shape(await setQty(food._id, 3))).toEqual({ lines: [['Food', 3, 1], ['Bowl', 1, 1]], sets: [['Puppy starter', 1]] });
    expect(shape(await setQty(food._id, 1)).lines[0]).toEqual(['Food', 1, 1]);
    await expect(setQty(food._id, 0)).rejects.toThrow('This product is part of a set in your cart');
    await expect(setQty(bowl._id, -4)).rejects.toThrow('This product is part of a set in your cart');
  });

  it('takes one set out at a time, leaving the extra units, and nothing for a set that is not there', async () => {
    const { combo, food } = await starter();
    await add(combo.id);
    expect(shape(await add(combo.id)).sets).toEqual([['Puppy starter', 2]]);
    await setQty(food._id, 3);
    expect(shape(await remove(combo.id))).toEqual({ lines: [['Food', 2, 1], ['Bowl', 1, 1]], sets: [['Puppy starter', 1]] });
    const empty = { lines: [['Food', 1, 0]], sets: [] };
    expect(shape(await remove(combo.id))).toEqual(empty);
    expect(shape(await remove(combo.id))).toEqual(empty);
  });

  it('counts a unit towards one set only, when two sets share a product', async () => {
    const { combo, food, bowl } = await starter();
    const rope = await product('Rope', 100);
    const second = await save(input([{ product_id: food._id }, { product_id: rope._id }], { name: 'Play' }));
    await add(combo.id);
    expect(shape(await add(second.id))).toEqual({ lines: [['Food', 2, 2], ['Bowl', 1, 1], ['Rope', 1, 1]], sets: [['Puppy starter', 1], ['Play', 1]] });
    await expect(setQty(food._id, 1)).rejects.toThrow('part of a set');
    expect(shape(await remove(second.id))).toEqual({ lines: [['Food', 1, 1], ['Bowl', 1, 1]], sets: [['Puppy starter', 1]] });
    expect(String(bowl._id)).toMatch(/./);
  });

  it('lets go of the products when the combo ends or grows', async () => {
    const { combo, food, bowl } = await starter();
    await add(combo.id);
    await save(input([{ product_id: food._id, qty: 2 }, { product_id: bowl._id }]), combo.id);
    expect(shape(await setQty(food._id, 1)).sets).toEqual([]);
    const rope = await product('Rope', 100);
    await save(input([{ product_id: food._id }, { product_id: bowl._id }, { product_id: rope._id }]), combo.id);
    expect(shape(await setQty(food._id, 1)).sets).toEqual([]);
    await save(input([{ product_id: food._id }, { product_id: bowl._id }], { is_active: false }), combo.id);
    expect(shape(await setQty(food._id, 0))).toEqual({ lines: [['Bowl', 1, 0]], sets: [] });
  });

  it('forgets its sets when it is emptied, and brings a guest’s along at sign-in', async () => {
    const { combo } = await starter();
    const [play, buyer] = [await save(input([{ product_id: (await product('Rope', 100))._id, qty: 2 }], { name: 'Play' })), { user: { id: new Types.ObjectId().toHexString(), roles: [] } } as unknown as GraphQLContext];
    await add(combo.id);
    await add(play.id);
    await Mutation.storeAddComboToCart(undefined, { combo_id: combo.id }, buyer);
    const merged = await Mutation.storeMergeGuest(undefined, { cart_token: TOKEN }, buyer);
    expect(shape(merged)).toEqual({ lines: [['Food', 1, 1], ['Bowl', 1, 1], ['Rope', 2, 2]], sets: [['Puppy starter', 1], ['Play', 1]] });
    expect(await Mutation.storeClearCart(undefined, {}, buyer)).toMatchObject({ lines: [], sets: [] });
    expect((await StoreCartModel.findOne({ owner_key: `u:${buyer.user?.id}` }).lean())?.sets).toEqual([]);
  });

  it('puts the whole set in and takes the saving off, however the products got there', async () => {
    const { combo, food, bowl } = await starter();
    expect(await add(combo.id)).toMatchObject({ item_count: 2, items_total: 358, combo_discount: 35, combos: [{ combo_id: combo.id, name: 'Puppy starter', times: 1, saving: 35 }] });
    expect(await add(combo.id)).toMatchObject({ item_count: 4, combo_discount: 70 });
    await remove(combo.id);
    await remove(combo.id);
    for (const p of [food, bowl]) await Mutation.storeAddToCart(undefined, { cart_token: TOKEN, product_id: String(p._id), qty: 1 }, guest);
    const one = await Mutation.storeSetCartQty(undefined, { cart_token: TOKEN, product_id: String(bowl._id), qty: 0 }, guest);
    expect(one).toMatchObject({ combo_discount: 0, combos: [] });
    expect(await Mutation.storeAddToCart(undefined, { cart_token: TOKEN, product_id: String(bowl._id), qty: 1 }, guest)).toMatchObject({ combo_discount: 35 });
    expect(String(food._id)).toBe(one.lines[0].product_id);
  });

  it('adds all of a set or none of it', async () => {
    const { combo, bowl } = await starter();
    await StoreProductModel.updateOne({ _id: bowl._id }, { $set: { inventory_count: 0 } });
    await expect(add(combo.id)).rejects.toThrow('This product is out of stock');
    expect(await Query.storeCart(undefined, { cart_token: TOKEN }, guest)).toMatchObject({ item_count: 0 });
    await expect(add(new Types.ObjectId().toHexString())).rejects.toThrow('This combo has ended');
  });

  it('keeps a coupon off the combo price unless the operator allows both', async () => {
    const { combo } = await starter();
    await CouponModel.create({ code: 'TEN', discount_pct: 10, scope: 'STORE' });
    await add(combo.id);
    const apply = () => Mutation.storeApplyCoupon(undefined, { cart_token: TOKEN, code: 'TEN' }, guest);
    await expect(apply()).rejects.toThrow('A coupon cannot be added to a combo price');
    const extra = await product('Extra', 200);
    await Mutation.storeAddToCart(undefined, { cart_token: TOKEN, product_id: String(extra._id), qty: 1 }, guest);
    expect(await apply()).toMatchObject({ combo_discount: 35, coupon_discount: 20 });
  });

  it('charges at checkout exactly what the cart showed', async () => {
    const { combo } = await starter();
    await add(combo.id);
    const quote = await storeCheckoutService.quote(guest, { cart_token: TOKEN });
    expect(quote).toMatchObject({ items_total: 358, combo_discount: 35, discount_total: 35, total: 323, combos: [expect.objectContaining({ saving: 35 })] });
  });

  it('counts more of the same onto the line, and stops at a full cart', async () => {
    const { combo, food, bowl } = await starter();
    await StoreCartModel.create({ owner_key: `g:${TOKEN}`, items: Array.from({ length: 50 }, () => ({ product_id: new Types.ObjectId(), variant_id: '', qty: 1 })) });
    await expect(add(combo.id)).rejects.toThrow('Your cart is full');
    await StoreCartModel.deleteMany({});
    await Mutation.storeAddToCart(undefined, { cart_token: TOKEN, product_id: String(food._id), qty: 1 }, guest);
    const cart = await add(combo.id);
    expect(cart.lines.map((line) => [line.product_id, line.quantity])).toEqual([[String(food._id), 2], [String(bowl._id), 1]]);
    // One spare unit is left over: it is not a second set.
    expect(cart).toMatchObject({ combo_discount: 35 });
  });

  it('takes a product code off its own product only, and says when it is not here', async () => {
    const [food, bowl] = [await product('Food', 100), await product('Bowl', 300)];
    await CouponModel.create({ code: 'BOWL', discount_pct: 10, scope: 'STORE', product_ids: [bowl._id] });
    const put = (id: unknown) => Mutation.storeAddToCart(undefined, { cart_token: TOKEN, product_id: String(id), qty: 1 }, guest);
    const apply = () => Mutation.storeApplyCoupon(undefined, { cart_token: TOKEN, code: 'bowl' }, guest);
    await put(food._id);
    await expect(apply()).rejects.toThrow('This coupon applies to products that are not in your cart');
    await put(bowl._id);
    expect(await apply()).toMatchObject({ coupon_discount: 30 });
  });

  it('shows the operator what the combos took off an order, and nothing for one from before combos', async () => {
    for (const [store, expected] of [[{ combo_discount: 35 }, 35], [undefined, 0]] as const) {
      const payment = await PaymentModel.collection.insertOne({ payment_id: `pay-${expected}`, status: 'SUCCESS', total: 323, metadata: { source: 'store_checkout', store } } as never);
      const order = await ProductOrderModel.collection.insertOne({ order_no: `PS-${expected}`, channel: 'PET_STORE', payment_id: payment.insertedId, buyer_email: 'a@duncit.com', items: [], status_history: [], created_at: new Date(), updated_at: new Date() } as never);
      expect((await storeOrderService.adminDetail(String(order.insertedId))).payment).toMatchObject({ combo_discount: expected });
    }
  });

  it('leaves an Autoship cycle to its own discount', async () => {
    const ropes = await product('Rope', 100);
    await save(input([{ product_id: ropes._id, qty: 2 }], { name: 'Two ropes' }));
    const settings = await getStoreSettings();
    const lines = await resolveStoreLines([{ product_id: ropes._id, variant_id: '', qty: 2 }], settings);
    const quote = await priceStoreCart({ lines, settings, pincode: '', paymentMethod: 'PREPAID', autoship: { product_id: String(ropes._id), variant_id: '', pct: 5 } });
    expect(quote).toMatchObject({ combo_discount: 0, autoship_discount: 10 });
  });
});
