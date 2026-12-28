import { Types } from 'mongoose';
import { comboSaving, combosOnCart, type ComboLine } from '../../store.combos.pricing';
import type { IStoreCombo } from '../../storeCombo.model';

/** Combo money: whole rupees, one unit in one set only, and what is left for a coupon. */

const id = () => new Types.ObjectId();
const [food, bowl, treats] = [id(), id(), id()];

const line = (product: Types.ObjectId, unit_cost: number, quantity = 1, variant_id = ''): ComboLine => ({ product_id: String(product), variant_id, quantity, unit_cost });
const combo = (over: Partial<IStoreCombo> & { items: IStoreCombo['items'] }): IStoreCombo =>
  ({ _id: id(), name: 'Set', slug: 'set', offer_type: 'PERCENT', offer_value: 10, allow_coupon: false, ...over }) as IStoreCombo;
const of = (product_id: Types.ObjectId, qty = 1, variant_id = '') => ({ product_id, qty, variant_id });

const STARTER = [of(food), of(bowl), of(treats)];
const CART = [line(food, 109), line(bowl, 249), line(treats, 179)];

describe('comboSaving', () => {
  it('floors a percentage to whole rupees', () => {
    expect(comboSaving({ offer_type: 'PERCENT', offer_value: 10 }, 537)).toBe(53);
  });
  it('is the gap to a fixed price, and nothing when the set already costs less', () => {
    expect(comboSaving({ offer_type: 'FIXED_PRICE', offer_value: 499 }, 537)).toBe(38);
    expect(comboSaving({ offer_type: 'FIXED_PRICE', offer_value: 600 }, 537)).toBe(0);
  });
  it('never takes off more than the set costs', () => {
    expect(comboSaving({ offer_type: 'PERCENT', offer_value: 150 }, 200)).toBe(200);
  });
});

describe('combosOnCart', () => {
  it('takes the saving off a full set and keeps those units away from coupons', () => {
    const out = combosOnCart([combo({ items: STARTER })], CART);
    expect(out).toMatchObject({ discount: 53, coupon_base: [0, 0, 0] });
    expect(out.applied).toEqual([expect.objectContaining({ times: 1, saving: 53 })]);
  });

  it('gives nothing for a set that is not complete, in the wrong size, or empty', () => {
    expect(combosOnCart([combo({ items: STARTER })], CART.slice(0, 2)).discount).toBe(0);
    expect(combosOnCart([combo({ items: [of(food, 1, 'small'), of(bowl)] })], CART).discount).toBe(0);
    expect(combosOnCart([combo({ items: [] })], CART)).toMatchObject({ discount: 0, applied: [] });
    expect(combosOnCart([combo({ items: [of(food, 2)] })], CART).applied).toEqual([]);
  });

  it('counts each full set, and leaves the spare unit to a coupon', () => {
    const out = combosOnCart([combo({ items: [of(food), of(bowl)] })], [line(food, 100, 3), line(bowl, 200, 2)]);
    expect(out.applied[0]).toMatchObject({ times: 2, saving: 60 });
    expect(out.coupon_base).toEqual([100, 0]);
  });

  it('never uses one unit in two sets: the bigger saving wins', () => {
    const small = combo({ slug: 'small', items: [of(food), of(bowl)] });
    const big = combo({ slug: 'big', offer_value: 20, items: STARTER });
    expect(combosOnCart([small, big], CART).applied.map((a) => a.slug)).toEqual(['big']);
  });

  it('lets a coupon see the combo price when the operator allows both', () => {
    const out = combosOnCart([combo({ items: [of(food), of(bowl)], allow_coupon: true })], [line(food, 100), line(bowl, 300)]);
    expect(out.discount).toBe(40);
    expect(out.coupon_base).toEqual([90, 270]);
  });
});
