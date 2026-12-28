// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';

import { card, cartLine, cartOf, combo } from '../../../__tests__/support/fixtures';
import { openStore, setUpStoreApp, type Answers } from '../../../__tests__/support/store-app';

setUpStoreApp();

const SET = combo('c1', { slug: 'puppy-starter', description: 'For the first week.' });
const CART = cartOf([cartLine('food')]);
const answers = (over: Answers = {}): Answers => ({
  EcommStoreCombo: { storeCombo: SET, storeCombos: [SET, combo('c2', { slug: 'walk-kit', name: 'Walk kit' })] },
  EcommStoreProductsByIds: { storeProductsByIds: [card('food', { title: 'Puppy food' }), card('bowl', { title: 'Steel bowl' })] },
  EcommStoreAddCombo: { storeAddComboToCart: CART },
  EcommStoreAddToCart: { storeAddToCart: CART },
  ...over,
});

describe('a combo’s own page', () => {
  it('shows the set with what each part costs, and adds all of it', async () => {
    const { user, asked } = await openStore('/combos/puppy-starter', answers());
    expect(await screen.findByRole('heading', { level: 1, name: 'Puppy starter' })).toBeTruthy();
    expect(asked('EcommStoreCombo')).toEqual([{ slug: 'puppy-starter' }]);
    expect(screen.getByText('For the first week.')).toBeTruthy();
    expect(screen.getAllByText('₹100')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Add the set: Puppy starter' }));
    expect(await screen.findByRole('dialog', { name: 'Added to your cart' })).toBeTruthy();
    expect(asked('EcommStoreAddCombo')).toMatchObject([{ combo_id: 'c1' }]);
  });

  it('lets each product be opened, or added alone', async () => {
    const { user, asked } = await openStore('/combos/puppy-starter', answers());
    const parts = within(await screen.findByRole('region', { name: 'What is in it' }));
    expect(asked('EcommStoreProductsByIds')).toEqual([{ ids: ['food', 'bowl'] }]);
    expect(parts.getAllByRole('link', { name: 'Steel bowl' })[0].getAttribute('href')).toBe('/p/bowl');
    await user.click(parts.getByRole('button', { name: 'Add Steel bowl to cart' }));
    expect(asked('EcommStoreAddToCart')).toMatchObject([{ product_id: 'bowl', qty: 1 }]);
    expect(asked('EcommStoreAddCombo')).toEqual([]);
  });

  it('leads to the other sets, each to its own page', async () => {
    await openStore('/combos/puppy-starter', answers());
    expect((await screen.findByRole('link', { name: 'Walk kit' })).getAttribute('href')).toBe('/combos/walk-kit');
  });

  it('says less when there is less: a picture of its own, no description, no other set', async () => {
    const alone = combo('c1', { slug: 'puppy-starter', image_url: 'https://img.test/set.webp' });
    await openStore('/combos/puppy-starter', answers({ EcommStoreCombo: { storeCombo: alone, storeCombos: [alone] }, EcommStoreProductsByIds: { storeProductsByIds: [] } }));
    await screen.findByRole('heading', { level: 1, name: 'Puppy starter' });
    expect(screen.queryByRole('region', { name: 'What is in it' })).toBeNull();
    expect(screen.queryByText('Other sets')).toBeNull();
  });

  it('is not found once it has ended, and says why when it cannot load', async () => {
    const { unmount } = await openStore('/combos/old', { EcommStoreCombo: { storeCombo: null, storeCombos: [] } });
    expect(await screen.findByText('Page not found')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Add the set/ })).toBeNull();
    unmount();
    await openStore('/combos/old', { EcommStoreCombo: () => { throw new Error('Resting'); } });
    expect((await screen.findByRole('alert')).textContent).toContain('Resting');
  });
});
