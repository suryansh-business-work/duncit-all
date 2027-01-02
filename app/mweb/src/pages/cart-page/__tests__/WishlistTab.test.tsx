import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { wishlistKey } from '@duncit/utils';

import WishlistTab from '../WishlistTab';
import { swipeAndDelete } from '../../../components/motion/__tests__/swipe';

const store = vi.hoisted(() => ({ items: [] as object[], remove: vi.fn(), moveToCart: vi.fn() }));

vi.mock('../../../components/cart/WishlistContext', () => ({ useWishlist: () => store }));
vi.mock('../../../hooks/usePricing', () => ({ usePricing: () => ({ format: (n: number) => `Rs ${n}` }) }));

const apron = {
  pod_id: 'p1',
  pod_title: 'Sunset Jam',
  club_slug: 'club-one',
  product_id: 'c',
  variant_id: '',
  variant_label: '',
  product_name: 'Studio apron',
  image_url: '',
  unit_cost: 249,
  max_quantity: 3,
};

const renderTab = () =>
  render(
    <MemoryRouter>
      <WishlistTab />
    </MemoryRouter>,
  );

describe('WishlistTab', () => {
  beforeEach(() => {
    store.items = [apron];
    store.remove.mockClear();
    store.moveToCart.mockClear();
  });

  it('says so when nothing is saved', () => {
    store.items = [];
    renderTab();
    expect(screen.queryByTestId('wishlist-list')).not.toBeInTheDocument();
    expect(screen.getByTestId('wishlist-empty')).toBeInTheDocument();
  });

  it('removes from the row button and from a swipe through the same handler', () => {
    renderTab();
    const key = wishlistKey(apron);
    fireEvent.click(screen.getByTestId(`wishlist-remove-${key}`));
    swipeAndDelete(`wishlist-swipe-${key}`);
    expect(store.remove.mock.calls).toEqual([[apron], [apron]]);
    expect(store.moveToCart).not.toHaveBeenCalled();
  });
});
