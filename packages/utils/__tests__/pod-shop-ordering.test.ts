import { describe, expect, it } from 'vitest';
import { canOrderAll, canOrderProduct, SHOP_ORDERING_OPEN } from '../src/pod-shop-ordering';

describe('pod shop ordering', () => {
  it('sells everything until the server says otherwise', () => {
    expect(canOrderProduct(SHOP_ORDERING_OPEN, 'a')).toBe(true);
    expect(canOrderAll(SHOP_ORDERING_OPEN, ['a', 'b'])).toBe(true);
    expect(canOrderAll(SHOP_ORDERING_OPEN, [])).toBe(true);
  });

  it('sells nothing while the shop is closed', () => {
    const closed = { open: false, closed_product_ids: [] };
    expect(canOrderProduct(closed, 'a')).toBe(false);
    expect(canOrderAll(closed, ['a'])).toBe(false);
    expect(canOrderAll(closed, [])).toBe(false);
  });

  it('holds only the closed products, and any cart that carries one', () => {
    const ordering = { open: true, closed_product_ids: ['b'] };
    expect(canOrderProduct(ordering, 'a')).toBe(true);
    expect(canOrderProduct(ordering, 'b')).toBe(false);
    expect(canOrderAll(ordering, ['a'])).toBe(true);
    expect(canOrderAll(ordering, ['a', 'b'])).toBe(false);
  });
});
