// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';

import { card, cartLine, cartOf, searchPage } from '../../../__tests__/support/fixtures';
import { openStore, setUpStoreApp } from '../../../__tests__/support/store-app';

setUpStoreApp();

const shelf = { EcommStoreSearch: { storeSearch: searchPage([card('bed', { title: 'Cosy bed' }), card('gone', { title: 'Rope', in_stock: false })]) } };

describe('the side cart', () => {
  it('opens on the first product, offers what goes with it, and asks again once that is in', async () => {
    let cart = cartOf([]);
    const add = (id: string) => { cart = cartOf([...cart.lines, cartLine(id)]); return cart; };
    const { user, asked } = await openStore('/shop', {
      ...shelf,
      EcommStoreCart: () => ({ storeCart: cart }),
      EcommStoreAddToCart: ({ product_id }: { product_id: string }) => ({ storeAddToCart: add(product_id) }),
      EcommStoreCartSuggestions: () => ({ storeCartSuggestions: cart.lines.some((line) => line.product_id === 'mat') ? [] : [card('mat', { title: 'Soft mat', price: 99 })] }),
    });
    await user.click(await screen.findByRole('button', { name: 'Add Cosy bed to cart' }));
    const drawer = within(await screen.findByRole('dialog', { name: 'Added to your cart' }));
    const more = within(await drawer.findByRole('region', { name: 'Goes well with it' }));
    expect(more.getByRole('link', { name: 'Soft mat' }).getAttribute('href')).toBe('/p/mat');
    await user.click(more.getByRole('button', { name: 'Add Soft mat to cart' }));
    await waitFor(() => expect(drawer.queryByRole('region', { name: 'Goes well with it' })).toBeNull());
    expect(asked('EcommStoreCartSuggestions').length).toBeGreaterThan(1);
  });

  it('closes on the way to a suggested product', async () => {
    const { user, at } = await openStore('/shop', { ...shelf, EcommStoreCart: { storeCart: cartOf([cartLine('bed')]) }, EcommStoreCartSuggestions: { storeCartSuggestions: [card('mat', { title: 'Soft mat' })] }, EcommStoreProduct: { storeProduct: null } });
    await user.click(await screen.findByTestId('header-cart'));
    await user.click(await screen.findByRole('link', { name: 'Soft mat' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(at()).toBe('/p/mat');
  });
});

describe('a sold-out card', () => {
  it('leads to the page that says when it is back', async () => {
    await openStore('/shop', shelf);
    expect((await screen.findByRole('link', { name: 'Tell me when Rope is back' })).getAttribute('href')).toBe('/p/gone');
  });
});
