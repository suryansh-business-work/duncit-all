// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';

import { card, cartLine, cartOf, quoteOf, searchPage } from '../../../__tests__/support/fixtures';
import { openStore, setUpStoreApp, type Answers } from '../../../__tests__/support/store-app';
import type { StoreCart, StoreCartSet } from '../../../graphql/cart';
import { splitCart } from '../cartSets';

setUpStoreApp();
beforeEach(() => localStorage.setItem('ecomm_pincode', '201017'));

const set = (id: string, items: [string, number][], over: Partial<StoreCartSet> = {}): StoreCartSet => ({
  combo_id: id,
  name: 'Puppy starter',
  slug: 'puppy-starter',
  quantity: 1,
  items: items.map(([product_id, quantity]) => ({ product_id, variant_id: '', quantity, image_url: `https://img.test/${product_id}-cover.webp`, __typename: 'StoreCartSetItem' }) as never),
  ...({ __typename: 'StoreCartSet' } as object),
  ...over,
});
const line = (id: string, quantity: number, set_quantity: number) => cartLine(id, { quantity, set_quantity, unit_price: 100, line_total: 100 * quantity });
const saving = { combos: [{ combo_id: 'c1', name: 'Puppy starter', times: 1, saving: 35, __typename: 'StoreAppliedCombo' } as never], combo_discount: 35 };
/** Food twice (one of them extra) and a bowl in the set, and a mat that is in none. */
const CART = cartOf([line('food', 2, 1), line('bowl', 1, 1), line('mat', 1, 0)], { sets: [set('c1', [['food', 1], ['bowl', 1]])], ...saving });

const kept = (start: StoreCart): Answers => ({
  EcommStoreCart: { storeCart: start },
  EcommStoreSetCartQty: { storeSetCartQty: start },
  EcommStoreRemoveCombo: { storeRemoveComboFromCart: cartOf([line('food', 1, 0), line('mat', 1, 0)]) },
});
const theSet = async (inside = screen as Pick<typeof screen, 'findByRole'>) => within(await inside.findByRole('group', { name: /^Puppy starter set/ }));

describe('splitCart', () => {
  it('puts extras on the first set that has the product, and the rest outside', () => {
    const sets = [set('c1', [['food', 1], ['bowl', 1]]), set('c2', [['food', 2], ['gone', 1]])];
    const { sets: drawn, loose } = splitCart([line('food', 5, 3), line('bowl', 1, 1), line('mat', 1, 0)], sets);
    expect(drawn.map(({ rows }) => rows.map((row) => [row.line.product_id, row.line.quantity, row.own, row.elsewhere, row.line.line_total]))).toEqual([
      [['food', 3, 1, 2, 300], ['bowl', 1, 1, 0, 100]],
      [['food', 2, 2, 3, 200]],
    ]);
    expect(loose.map((l) => l.product_id)).toEqual(['mat']);
  });

  it('keeps the line’s own picture when the set has none', () => {
    const bare = set('c1', [['food', 1]]);
    bare.items[0].image_url = '';
    expect(splitCart([line('food', 1, 1)], [bare]).sets[0].rows[0].line.image_url).toBe('https://img.test/food.jpg');
  });
});

describe('a set in the cart', () => {
  it('holds its products together: the set’s own units stay, extras go up and down', async () => {
    const { user, asked } = await openStore('/cart', kept(CART));
    const box = await theSet();
    expect(box.getByRole('link', { name: 'Puppy starter set' }).getAttribute('href')).toBe('/combos/puppy-starter');
    expect(box.getByText('Save ₹35')).toBeTruthy();
    expect(box.getByText('1 in the set, 1 extra')).toBeTruthy();
    expect(box.getByText('1 in the set')).toBeTruthy();
    expect(box.queryByText('Product mat')).toBeNull();
    // Nothing in the set can be removed on its own; the mat outside it can.
    expect(box.queryByRole('button', { name: /^Remove Product/ })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Remove Product mat' }).length).toBeGreaterThan(0);
    expect(box.getByRole<HTMLButtonElement>('button', { name: 'One fewer Product bowl' }).disabled).toBe(true);
    await user.click(box.getByRole('button', { name: 'One fewer Product food' }));
    await user.click(box.getByRole('button', { name: 'One more Product bowl' }));
    await waitFor(() => expect(asked('EcommStoreSetCartQty')).toMatchObject([{ product_id: 'food', qty: 1 }, { product_id: 'bowl', qty: 2 }]));
  });

  it('looks the same in the side cart', async () => {
    const { user } = await openStore('/contact', kept(CART));
    await user.click(await screen.findByTestId('header-cart'));
    const drawer = within(await screen.findByRole('dialog', { name: 'Your cart' }));
    expect((await theSet(drawer)).getByText('1 in the set, 1 extra')).toBeTruthy();
    expect(drawer.getByText('Product mat')).toBeTruthy();
  });

  it('counts the units another set holds when a quantity changes', async () => {
    const cart = cartOf([line('food', 3, 3)], { sets: [set('c1', [['food', 1]]), set('c2', [['food', 2]], { name: 'Big set' })] });
    const { user, asked } = await openStore('/cart', kept(cart));
    await user.click((await theSet()).getByRole('button', { name: 'One more Product food' }));
    await waitFor(() => expect(asked('EcommStoreSetCartQty')).toMatchObject([{ qty: 4 }]));
  });

  it('leaves whole, and says so when that fails', async () => {
    const { user, asked } = await openStore('/cart', kept(CART));
    await user.click((await theSet()).getByRole('button', { name: 'Remove the set: Puppy starter' }));
    await waitFor(() => expect(screen.queryByRole('group', { name: /Puppy starter set/ })).toBeNull());
    expect(asked('EcommStoreRemoveCombo')).toMatchObject([{ combo_id: 'c1' }]);
    expect(screen.getAllByRole('button', { name: 'Remove Product food' }).length).toBeGreaterThan(0);
  });

  it('stays when it cannot be removed', async () => {
    const { user } = await openStore('/cart', { ...kept(CART), EcommStoreRemoveCombo: () => { throw new Error('Not just now'); } });
    await user.click((await theSet()).getByRole('button', { name: 'Remove the set: Puppy starter' }));
    expect(await screen.findByText('Not just now')).toBeTruthy();
    expect(await theSet()).toBeTruthy();
  });

  it('says how many there are of it, and nothing of a saving it no longer earns', async () => {
    await openStore('/cart', kept(cartOf([line('food', 2, 2)], { sets: [set('c1', [['food', 2]], { quantity: 2 })] })));
    const box = await theSet();
    expect(box.getByRole('link', { name: 'Puppy starter set × 2' })).toBeTruthy();
    expect(box.queryByText(/^Save/)).toBeNull();
  });
});

describe('a set at checkout', () => {
  it('is all there, in its wrapper, with room for extras only', async () => {
    const { user, asked } = await openStore('/checkout', { ...kept(CART), EcommStoreCheckoutQuote: { storeCheckoutQuote: quoteOf(CART, saving) } });
    const panel = within(await screen.findByRole('complementary', { name: 'Order summary' }));
    const box = await theSet(panel);
    expect(box.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Product food1 in the set, 1 extra2₹200', 'Product bowl1 in the set1₹100']);
    expect(box.getByRole<HTMLButtonElement>('button', { name: 'One fewer Product bowl' }).disabled).toBe(true);
    await user.click(box.getByRole('button', { name: 'One more Product food' }));
    await waitFor(() => expect(asked('EcommStoreSetCartQty')).toMatchObject([{ product_id: 'food', qty: 3 }]));
    expect(panel.getByText('Product mat')).toBeTruthy();
  });

  it('draws the summary from the cart, sets and savings, until a price comes back', async () => {
    const bare = cartOf([line('food', 1, 1), cartLine('none', { quantity: 0, line_total: 0 })], { sets: [set('c1', [['food', 1]])] });
    await openStore('/checkout', { ...kept(bare), EcommStoreCheckoutQuote: () => { throw new Error('Resting'); } });
    const panel = within(await screen.findByRole('complementary', { name: 'Order summary' }));
    expect((await theSet(panel)).queryByText(/^Save/)).toBeNull();
    // Nothing of a sold-out line can be bought, so there is nothing to step.
    expect(panel.queryByRole('button', { name: /Product none/ })).toBeNull();
  });
});

describe('a product card of something in a set', () => {
  it('cannot take the set’s own unit out', async () => {
    await openStore('/shop', { ...kept(CART), EcommStoreSearch: { storeSearch: searchPage([card('bowl', { title: 'Bowl' })]) } });
    expect((await screen.findByRole<HTMLButtonElement>('button', { name: 'One fewer Bowl' })).disabled).toBe(true);
  });
});
