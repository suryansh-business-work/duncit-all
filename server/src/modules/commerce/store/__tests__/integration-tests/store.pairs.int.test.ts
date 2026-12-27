import type { GraphQLContext } from '@context';
import { storeAdminProductsService } from '../../store.admin.products.service';
import { storeResolvers } from '../../store.resolver';
import { StoreProductModel } from '../../storeProduct.model';
import { StorePetTypeModel } from '../../storeTaxonomy.model';

/** What goes with what: the operator's picks first, and never a thing already in the cart. */

const TOKEN = 'guest-cart-token-000000000001';
const guest = { user: null } as unknown as GraphQLContext;
const { Query, Mutation } = storeResolvers;

let seq = 0;
const product = (name: string, over: Record<string, unknown> = {}, store: Record<string, unknown> = {}) =>
  StoreProductModel.create({ product_name: name, sku: `P-${++seq}`, unit_cost: 100, inventory_count: 5, status: 'PUBLISHED', ...over, store: { slug: `p-${seq}`, ...store } });
const add = (id: unknown) => Mutation.storeAddToCart(undefined, { cart_token: TOKEN, product_id: String(id), qty: 1 }, guest);
const suggested = async () => (await Query.storeCartSuggestions(undefined, { cart_token: TOKEN }, guest)).map((p) => p.title);

describe('cart suggestions', () => {
  it('has nothing to say about an empty cart', async () => {
    expect(await suggested()).toEqual([]);
  });

  it('offers the picks in order, skipping what is in the cart or sold out', async () => {
    const [bowl, treats, sold, mat] = [await product('Bowl'), await product('Treats'), await product('Sold', { inventory_count: 0 }), await product('Mat')];
    const food = await product('Food', {}, { pairs_with: [sold._id, bowl._id, treats._id, mat._id] });
    await add(food._id);
    expect(await suggested()).toEqual(['Bowl', 'Treats']);
    await add(bowl._id);
    expect(await suggested()).toEqual(['Treats', 'Mat']);
    expect((await Query.storeProductPairs(undefined, { product_id: String(food._id) })).map((p) => p.title)).toEqual(['Bowl', 'Treats', 'Mat']);
  });

  it('has no pairs for a product nobody picked for, or one that is gone', async () => {
    const food = await product('Food');
    for (const id of [String(food._id), '0123456789abcdef01234567']) expect(await Query.storeProductPairs(undefined, { product_id: id })).toEqual([]);
  });

  it('fills up with products for the same pet when the picks run out', async () => {
    const dogs = await StorePetTypeModel.create({ name: 'Dogs', slug: 'dogs' });
    const bowl = await product('Bowl', {}, { pet_type_ids: [dogs._id] });
    const food = await product('Food', {}, { pet_type_ids: [dogs._id], pairs_with: [bowl._id] });
    await product('Leash', {}, { pet_type_ids: [dogs._id] });
    await product('Gone', { inventory_count: 0 }, { pet_type_ids: [dogs._id] });
    await add(food._id);
    expect(await suggested()).toEqual(['Bowl', 'Leash']);
  });
});

describe('picking them on a product', () => {
  it('keeps at most three, never the product itself, and an older console leaves them alone', async () => {
    const others = [await product('A'), await product('B'), await product('C'), await product('D')];
    const food = await product('Food', { status: 'DRAFT' });
    const save = (input: Record<string, unknown>) => storeAdminProductsService.save('', String(food._id), { product_name: 'Food', title: 'Food', ...input }, 'DRAFT');
    const saved = await save({ pairs_with: [food._id, ...others.map((o) => o._id)].map(String) });
    expect(saved.pairs_with).toEqual(others.slice(0, 3).map((o) => String(o._id)));
    expect((await save({})).pairs_with).toHaveLength(3);
    expect((await save({ pairs_with: [] })).pairs_with).toEqual([]);
  });
});
