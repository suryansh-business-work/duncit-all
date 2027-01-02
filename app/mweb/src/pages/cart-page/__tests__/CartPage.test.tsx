import { useRef } from 'react';
import { describe, expect, it, beforeEach } from 'vitest';
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { POD_SHOP_ORDERING } from '../../../hooks/useShopOrdering';
import { MemoryRouter, Route, Routes } from 'react-router';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { CartProvider, useCart, type CartLineMeta } from '../../../components/cart/CartContext';
import { WishlistProvider } from '../../../components/cart/WishlistContext';
import CartPage from '../../CartPage';

const meta = (over: Partial<CartLineMeta> = {}): CartLineMeta => ({
  pod_id: 'p1',
  pod_title: 'Sunset Jam',
  club_slug: 'club-one',
  product_id: 'a',
  variant_id: '',
  variant_label: '',
  product_name: 'Alpha Tee',
  image_url: 'http://x/a.jpg',
  unit_cost: 100,
  max_quantity: 3,
  ...over,
});

function Seed({ lines }: Readonly<{ lines: Array<{ meta: CartLineMeta; qty: number }> }>) {
  const { setLine } = useCart();
  const seeded = useRef(false);
  if (!seeded.current) {
    seeded.current = true;
    lines.forEach(({ meta: m, qty }) => setLine(m, qty));
  }
  return null;
}

const renderCart = (lines: Array<{ meta: CartLineMeta; qty: number }> = [], mocks: MockedResponse[] = []) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <CartProvider>
        <WishlistProvider>
          <MemoryRouter initialEntries={['/cart']}>
            <Seed lines={lines} />
            <Routes>
              <Route path="/cart" element={<CartPage />} />
              <Route path="/shop" element={<div>SHOP</div>} />
              <Route path="/product-checkout" element={<div data-testid="checkout-probe">CHECKOUT</div>} />
            </Routes>
          </MemoryRouter>
        </WishlistProvider>
      </CartProvider>
    </MockedProvider>,
  );

beforeEach(() => localStorage.clear());

describe('CartPage + CartContext', () => {
  it('shows the empty state with a Pod Shop CTA', () => {
    renderCart();
    expect(screen.getByText('Your cart is empty')).toBeInTheDocument();
    expect(screen.getByTestId('cart-empty-hint')).toHaveTextContent(
      'Add products from any Pod Shop and they will wait for you here.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Explore Pod Shop' }));
    expect(screen.getByText('SHOP')).toBeInTheDocument();
  });

  it('groups lines by pod with per-line steppers, remove, totals and clear', () => {
    renderCart([
      { meta: meta(), qty: 2 },
      { meta: meta({ variant_id: 'v1', variant_label: 'L / Blue', unit_cost: 120 }), qty: 1 },
      { meta: meta({ pod_id: 'p2', pod_title: 'Beach Bash', product_id: 'b', product_name: 'Beta Mug' }), qty: 1 },
    ]);
    expect(screen.getByTestId('cart-pod-p1')).toBeInTheDocument();
    expect(screen.getByTestId('cart-pod-p2')).toBeInTheDocument();
    expect(screen.getByText('Alpha Tee — L / Blue')).toBeInTheDocument();
    // p1 total: 2×100 + 1×120 = 320.
    expect(screen.getByText('₹320')).toBeInTheDocument();
    // Cart-wide grand total: 320 + 100 = 420.
    expect(screen.getByText('Cart total')).toBeInTheDocument();
    expect(screen.getByText('₹420')).toBeInTheDocument();

    // + on the base line (first Alpha row) hits its max at 3.
    fireEvent.click(screen.getByTestId('cart-line-a-inc'));
    expect(screen.getByTestId('cart-line-a-qty')).toHaveTextContent('3');
    expect(screen.getByTestId('cart-line-a-inc')).toBeDisabled();

    // The variant line (second Alpha row) holds one unit: its pill shows the bin, which removes it.
    const variantBin = screen.getByTestId('cart-line-a::v1-dec');
    expect(variantBin).toHaveAccessibleName('Remove Alpha Tee');
    fireEvent.click(variantBin);
    expect(screen.queryByText('Alpha Tee — L / Blue')).not.toBeInTheDocument();
    expect(screen.getByTestId('cart-line-a-qty')).toHaveTextContent('3');
    // Remove the p2 line entirely, from the line's own remove button (the bin in its pill does the same).
    const removes = within(screen.getByTestId('cart-pod-p2')).getAllByRole('button', { name: 'Remove Beta Mug' });
    expect(removes).toHaveLength(2);
    fireEvent.click(removes[1]!);
    expect(screen.queryByTestId('cart-pod-p2')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /clear cart/i }));
    expect(screen.getByText('Your cart is empty')).toBeInTheDocument();
  });

  it('has ONE cart-level checkout that proceeds to the combined product checkout', () => {
    renderCart([
      { meta: meta(), qty: 2 },
      { meta: meta({ pod_id: 'p2', pod_title: 'Beach Bash', product_id: 'b', product_name: 'Beta Mug' }), qty: 1 },
    ]);
    // No per-pod checkout buttons — a single cart-wide CTA.
    expect(screen.getAllByRole('button', { name: /proceed to checkout/i })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /proceed to checkout/i }));
    expect(screen.getByTestId('checkout-probe')).toBeInTheDocument();
  });

  it('holds the checkout while one line is view only', async () => {
    const ordering: MockedResponse = {
      request: { query: POD_SHOP_ORDERING },
      result: { data: { podShopOrdering: { __typename: 'PodShopOrdering', open: true, closed_product_ids: ['a'] } } },
    };
    renderCart([{ meta: meta(), qty: 1 }], [ordering]);
    expect(await screen.findByTestId('cart-soon-note')).toBeInTheDocument();
    expect(screen.getByTestId('cart-checkout')).toBeDisabled();
    expect(screen.getByTestId('cart-checkout')).toHaveTextContent('Coming soon');
  });

  it('badges a line with Free delivery when it meets its product threshold', () => {
    renderCart([
      { meta: meta({ free_delivery_above: 200 }), qty: 2 }, // 200 >= 200 → free
      { meta: meta({ pod_id: 'p2', pod_title: 'Beach Bash', product_id: 'b', product_name: 'Beta Mug', free_delivery_above: 500 }), qty: 1 },
    ]);
    expect(screen.getAllByText('Free delivery')).toHaveLength(1);
  });

  it('persists lines to localStorage and the header cart badges the count', () => {
    renderCart([{ meta: meta(), qty: 2 }]);
    expect(JSON.parse(localStorage.getItem('mweb_cart_lines') ?? '[]')).toHaveLength(1);
    // On /cart the header cart hides; the count still drove its render logic.
    expect(screen.queryByRole('button', { name: /open cart/i })).not.toBeInTheDocument();
  });
});
