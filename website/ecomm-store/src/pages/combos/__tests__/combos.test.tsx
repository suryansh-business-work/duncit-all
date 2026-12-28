// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';

import { card, cartLine, cartOf, combo, product, section, variant } from '../../../__tests__/support/fixtures';
import { openStore, setUpStoreApp, type Answers } from '../../../__tests__/support/store-app';

setUpStoreApp();

const coupon = (code: string, over = {}) => ({ code, description: '', discount_pct: 10, min_order_amount: 0, new_customers_only: false, valid_until: null, for_all_products: true, products: [], __typename: 'StorePublicCoupon', ...over });
const answers = (combos: unknown[], coupons: unknown[] = []): Answers => ({ EcommStoreCombos: { storeCombos: combos }, EcommStoreCoupons: { storeCoupons: coupons } });
const FULL = cartOf([cartLine('food', { line_total: 109 }), cartLine('bowl', { line_total: 249 })], { combo_discount: 35, combos: [{ combo_id: 'c1', name: 'Puppy starter', times: 1, saving: 35, __typename: 'StoreAppliedCombo' } as never] });

describe('the combos page', () => {
  it('adds a whole set in one tap, and the cart says what it saved', async () => {
    const { user, asked } = await openStore('/combos', { ...answers([combo('c1', { description: 'For the first week.' })]), EcommStoreAddCombo: { storeAddComboToCart: FULL } });
    const set = within(await screen.findByRole('article'));
    expect(set.getByText('For the first week.')).toBeTruthy();
    expect(set.getByText(/358.*one by one/)).toBeTruthy();
    expect(set.getByText(/^Save .*35/)).toBeTruthy();
    expect(set.getByRole('link', { name: 'Puppy food' }).getAttribute('href')).toBe('/p/food');
    await user.click(set.getByRole('button', { name: 'Add the set: Puppy starter' }));
    const cart = within(await screen.findByRole('dialog', { name: 'Added to your cart' }));
    expect(cart.getByText('Puppy starter combo')).toBeTruthy();
    expect(cart.getByText(/^-.*35/)).toBeTruthy();
    // 109 + 249 - 35: what is left to pay.
    expect(cart.getByText(/323/)).toBeTruthy();
    expect(asked('EcommStoreAddCombo')[0]).toMatchObject({ combo_id: 'c1' });
    await user.click(cart.getByRole('button', { name: 'Keep shopping' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('says so when a set cannot be added, and offers no button for one that is sold out', async () => {
    const { user } = await openStore('/combos', {
      ...answers([combo('c1'), combo('c2', { name: 'Cat set', available: false, image_url: 'https://img.test/set.jpg', items: [{ ...combo('x').items[0], quantity: 2, variant_label: 'Pink' }] })]),
      EcommStoreAddCombo: () => { throw new Error('This product is out of stock'); },
    });
    const [first, second] = await screen.findAllByRole('article');
    await user.click(within(first).getByRole('button', { name: /Add the set/ }));
    expect(await screen.findByText('This product is out of stock')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(second).queryByRole('button')).toBeNull();
    expect(within(second).getByRole('listitem').textContent).toBe('2 × Puppy food, Pink');
  });

  it('has a line for a day with no sets, and one for a page that cannot load', async () => {
    const { unmount } = await openStore('/combos', answers([]));
    expect(await screen.findByText('No sets right now')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Coupons you can use' })).toBeNull();
    unmount();
    await openStore('/combos', { EcommStoreCombos: () => { throw new Error('Resting'); }, EcommStoreCoupons: { storeCoupons: [] } });
    expect((await screen.findByRole('alert')).textContent).toContain('Resting');
  });
});

describe('the coupons on it', () => {
  it('say their terms, and copy while the cart is empty', async () => {
    const { user } = await openStore('/combos', answers([], [
      coupon('WELCOME10', { description: 'Hello!', new_customers_only: true, min_order_amount: 299, valid_until: '2027-01-31T10:00:00.000Z' }),
      coupon('BOWL5', { discount_pct: 5, min_order_amount: 0, for_all_products: false, products: [{ id: 'b', slug: 'bowl', title: 'Steel bowl' }, { id: 'm', slug: 'mat', title: 'Mat' }] }),
    ]));
    const list = within(await screen.findByRole('region', { name: 'Coupons you can use' }));
    for (const words of ['10% off', 'Hello!', 'For your first order', /On orders of .*299/, /^Until .*2027/]) expect(list.getByText(words)).toBeTruthy();
    expect(list.getByRole('link', { name: 'Steel bowl' }).getAttribute('href')).toBe('/p/bowl');
    expect(list.queryByRole('button', { name: /Use the coupon/ })).toBeNull();
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('blocked'));
    await user.click(list.getByRole('button', { name: 'Copy the code WELCOME10' }));
    expect(write).toHaveBeenCalledWith('WELCOME10');
    expect(await screen.findByText('Code copied')).toBeTruthy();
    await user.click(list.getByRole('button', { name: 'Copy the code BOWL5' }));
    expect(await screen.findByText('Your code is BOWL5')).toBeTruthy();
  });

  it('go straight on a cart that has something in it, or say why not', async () => {
    let refuse = false;
    const { user, asked } = await openStore('/combos', {
      ...answers([], [coupon('TEN')]),
      EcommStoreCart: { storeCart: FULL },
      EcommStoreApplyCoupon: () => { if (refuse) throw new Error('A coupon cannot be added to a combo price'); return { storeApplyCoupon: FULL }; },
    });
    const use = await screen.findByRole('button', { name: 'Use the coupon TEN' });
    await user.click(use);
    expect((await screen.findByRole('alert')).textContent).toMatch(/coupon applied/i);
    refuse = true;
    await user.click(use);
    expect(await screen.findByText('A coupon cannot be added to a combo price')).toBeTruthy();
    expect(asked('EcommStoreApplyCoupon')[0]).toMatchObject({ code: 'TEN' });
  });
});

describe('COMBOS on the home page', () => {
  it('shows the sets, and the way to all of them', async () => {
    await openStore('/', { EcommStoreHome: { storeHome: [section('COMBOS', { combos: [combo('c1')] })] } });
    expect(await screen.findByRole('article')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Better together/ }).getAttribute('href')).toBe('/combos');
  });
});

describe('a product’s “Goes well with it”', () => {
  const open = (over = {}, more: Answers = {}) => openStore('/p/food', {
    EcommStoreProduct: { storeProduct: product({ slug: 'food', title: 'Puppy food', price: 109, ...over }) },
    EcommStoreProductPairs: { storeProductPairs: [card('bowl', { title: 'Steel bowl', price: 249 }), card('treats', { title: 'Treats', price: 179, lead_variant_id: 'v9' }), card('third', { title: 'Third' })] },
    ...more,
  });

  it('adds all of it one after another, then opens the cart', async () => {
    const { user, asked } = await open({}, { EcommStoreAddToCart: { storeAddToCart: FULL } });
    const pairs = within(await screen.findByRole('region', { name: 'Goes well with it' }));
    expect(pairs.getByText(/537/)).toBeTruthy();
    expect(pairs.queryByText('Third')).toBeNull();
    await user.click(pairs.getByRole('button', { name: 'Add all 3' }));
    expect(await screen.findByRole('dialog', { name: /cart/i })).toBeTruthy();
    expect(asked('EcommStoreAddToCart').map((v) => [v.product_id, v.variant_id, v.qty])).toEqual([[product().id, '', 1], ['bowl', '', 1], ['treats', 'v9', 1]]);
  });

  it('stays away for a product that is sold out', async () => {
    await open({ in_stock: false, available: 0 });
    await screen.findByRole('heading', { level: 1, name: 'Puppy food' });
    expect(screen.queryByRole('region', { name: 'Goes well with it' })).toBeNull();
  });

  it('takes the chosen size, and its price', async () => {
    const small = variant('Small', { price: 300 });
    const { user, asked } = await open({ has_variants: true, variants: [small], options: [{ name: 'Size', values: ['Small'], __typename: 'StoreOption' }], default_variant_id: small.id }, { EcommStoreAddToCart: () => { throw new Error('Sold out just now'); } });
    const pairs = within(await screen.findByRole('region', { name: 'Goes well with it' }));
    expect(pairs.getByText(/728/)).toBeTruthy();
    await user.click(pairs.getByRole('button', { name: 'Add all 3' }));
    expect(await screen.findByText('Sold out just now')).toBeTruthy();
    expect(asked('EcommStoreAddToCart')[0]).toMatchObject({ variant_id: small.id });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
