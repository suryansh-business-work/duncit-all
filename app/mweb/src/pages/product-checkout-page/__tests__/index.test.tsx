import '@testing-library/jest-dom/vitest';
import { useRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// lottie-react → lottie-web touches canvas getContext at import time (unavailable
// in jsdom); the confetti/success screens pull it in. Stub it out.
vi.mock('lottie-react', () => ({ default: () => null }));
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ProductCheckoutPage from '../index';
import { PRODUCT_CHECKOUT_GST } from '../useProductCheckoutBreakup';
import { CartProvider, useCart, type CartLineMeta } from '../../../components/cart/CartContext';
import {
  AVAILABLE_COUPONS,
  CHECKOUT_ME,
  DUMMY_PRODUCT_CHECKOUT,
  PREVIEW_COUPON,
  PRODUCT_SHIPPING_QUOTE,
  PUBLIC_FINANCE,
} from '../../checkout-page/queries';
import { POD_SHOP_ORDERING } from '../../../hooks/useShopOrdering';
import { gql } from '@apollo/client';
import { GRIEVANCE_OFFICER_SDL } from '@duncit/utils';

const meta = (over: Partial<CartLineMeta> = {}): CartLineMeta => ({
  pod_id: 'POD1',
  pod_title: 'Sunset Jam',
  club_slug: 'club-one',
  product_id: 'a',
  variant_id: '',
  variant_label: '',
  product_name: 'Alpha Tee',
  image_url: '',
  unit_cost: 100,
  max_quantity: 5,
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

const financeMock = (over: Record<string, unknown> = {}): MockedResponse => ({
  request: { query: PUBLIC_FINANCE },
  result: {
    data: {
      publicFinanceSettings: {
        platform_fee_pct: 10,
        gst_pct: 18,
        currency_symbol: '₹',
        dummy_mode: true,
        razorpay_enabled: false,
        ...over,
      },
    },
  },
});

const meMock = (): MockedResponse => ({
  request: { query: CHECKOUT_ME },
  result: {
    data: {
      me: {
        user_id: 'u1',
        first_name: 'Jane',
        last_name: 'Doe',
        email: 'jane@example.com',
        phone_number: '9876543210',
        phone_extension: '+91',
        address: {
          line1: '221B Baker Street',
          line2: '',
          landmark: '',
          city: 'London',
          state: 'LDN',
          pincode: '123456',
          country: 'India',
        },
      },
    },
  },
});

// The combined checkout is cart-wide — coupons are the GLOBAL set (pod_id null).
const couponsMock = (): MockedResponse => ({
  request: { query: AVAILABLE_COUPONS, variables: { pod_id: null } },
  result: { data: { availableCouponsForPod: [] } },
});

// Real server line shapes: one line per (pod, warehouse) group; free groups
// carry courier_name '' (no rate lookup ever ran).
const shippingMock = (): MockedResponse => ({
  request: { query: PRODUCT_SHIPPING_QUOTE, variables: () => true },
  result: {
    data: {
      productShippingQuote: {
        total: 80,
        currency_symbol: '₹',
        all_quoted: true,
        lines: [
          { pod_id: 'POD1', warehouse_id: 'w1', pickup_pincode: '560001', courier_name: 'BlueDart', charge: 80, quoted: true, free: false, etd: '' },
          { pod_id: 'POD2', warehouse_id: 'w2', pickup_pincode: '110001', courier_name: '', charge: 0, quoted: true, free: true, etd: '' },
        ],
      },
    },
  },
});

// Strict variables: the preview MUST be requested against the PRODUCT subtotal
// (250), never subtotal + shipping — the server discounts the subtotal only.
const couponPreviewMock = (): MockedResponse => ({
  request: {
    query: PREVIEW_COUPON,
    variables: { input: { code: 'SAVE10', pod_id: null, amount: 250 } },
  },
  result: {
    data: {
      previewCoupon: {
        ok: true,
        message: null,
        code: 'SAVE10',
        discount_pct: 10,
        original_total: 250,
        discount_amount: 25,
        final_total: 225,
        currency_symbol: '₹',
      },
    },
  },
});

const dummyMock = (): MockedResponse => ({
  // Answers only a payment that sends the total on the button: 2 x 100 + 100 + 80 delivery.
  request: { query: DUMMY_PRODUCT_CHECKOUT, variables: (vars) => vars.input.expected_total === 380 },
  result: {
    data: {
      dummyProductCheckout: {
        id: 'pay1',
        payment_id: 'PAY-9',
        invoice_no: 'INV-9',
        total: 280,
        currency_symbol: '₹',
        status: 'SUCCESS',
        paid_at: '2026-08-01T10:05:00.000Z',
        created_at: '2026-08-01T10:05:00.000Z',
      },
    },
  },
});

// The GST of the 2 x 100 cart plus 80 delivery, at the rates Finance set.
const gstMock = (): MockedResponse => ({
  request: {
    query: PRODUCT_CHECKOUT_GST,
    variables: (vars) => vars.input.delivery_charge === 80 && vars.input.coupon_code === null,
  },
  result: { data: { productCheckoutGst: { gst_pct: 9.5, gst_amount: 24.3 } } },
});

function renderPage(mocks: MockedResponse[], lines: Array<{ meta: CartLineMeta; qty: number }> = []) {
  return render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <CartProvider>
        <MemoryRouter initialEntries={['/product-checkout']}>
          <Seed lines={lines} />
          <Routes>
            <Route path="/" element={<div>HOME</div>} />
            <Route path="/cart" element={<div>CART</div>} />
            <Route path="/orders" element={<div>ORDERS</div>} />
            <Route path="/product-checkout" element={<ProductCheckoutPage />} />
          </Routes>
        </MemoryRouter>
      </CartProvider>
    </MockedProvider>,
  );
}

beforeEach(() => localStorage.clear());

describe('ProductCheckoutPage', () => {
  it('shows the empty state when the cart has no lines', async () => {
    renderPage([financeMock(), meMock(), couponsMock()]);
    expect(await screen.findByText('Nothing to checkout')).toBeInTheDocument();
    // The page keeps its title and back control with nothing to pay for.
    // With no history behind it, back leaves the person where they are.
    fireEvent.click(screen.getByTestId('product-checkout-page-header-back'));
    expect(screen.getByTestId('product-checkout-empty')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /back to cart/i }));
    expect(screen.getByText('CART')).toBeInTheDocument();
  });

  it('renders ALL cart lines across pods with per-warehouse delivery rows and ONE Pay', async () => {
    renderPage(
      [financeMock(), meMock(), couponsMock(), shippingMock()],
      [
        { meta: meta(), qty: 2 },
        { meta: meta({ pod_id: 'POD2', pod_title: 'Beach Bash', product_id: 'b', product_name: 'Beta Mug', unit_cost: 50 }), qty: 1 },
      ],
    );
    // The calm redesign dropped the "Complete your order" heading — the page
    // header now carries the title.
    expect(await screen.findByText('Product checkout')).toBeInTheDocument();
    expect(screen.getByTestId('checkout-pay-bar')).toBeInTheDocument();
    // Lines from BOTH pods, listed flat with NO pod titles (products and pods
    // are separate entities — the checkout never shows a pod title).
    expect(screen.queryByText('Sunset Jam')).not.toBeInTheDocument();
    expect(screen.queryByText('Beach Bash')).not.toBeInTheDocument();
    expect(screen.getByText('Alpha Tee')).toBeInTheDocument();
    expect(screen.getByText('Beta Mug')).toBeInTheDocument();
    expect(screen.getByText('Dummy')).toBeInTheDocument();
    // Per-warehouse delivery rows labelled by courier only — never pod-prefixed;
    // the free group falls back to the "Delivery" label) + total.
    expect(await screen.findByText('BlueDart')).toBeInTheDocument();
    expect(screen.getByText('Delivery')).toBeInTheDocument();
    expect(screen.getByText('Free')).toBeInTheDocument();
    expect(screen.getByText('Delivery total')).toBeInTheDocument();
    // ONE Pay button for the whole cart.
    expect(screen.getAllByRole('button', { name: /^pay/i })).toHaveLength(1);
    // Product summary — never a pod ticket line.
    expect(screen.queryByText(/Ticket/)).not.toBeInTheDocument();
  });

  it('names the Grievance Officer, with a way to complain, before Pay', async () => {
    const officer: MockedResponse = {
      request: { query: gql(GRIEVANCE_OFFICER_SDL) },
      result: {
        data: {
          grievanceOfficer: { name: 'Officer A', designation: 'Grievance Officer', email: 'o@example.test', phone: '', address: '' },
        },
      },
    };
    renderPage([financeMock(), meMock(), couponsMock(), shippingMock(), officer], [{ meta: meta(), qty: 2 }]);
    expect(await screen.findByTestId('pay-grievance')).toHaveTextContent('Officer A, Grievance Officer, o@example.test');
    expect(screen.getByTestId('pay-grievance-link')).toHaveAttribute('href', '/support/grievance');
  });

  it('offers no Duncit Coins on the shop bill', async () => {
    renderPage([financeMock(), meMock(), couponsMock(), shippingMock()], [{ meta: meta(), qty: 2 }]);
    await screen.findByText('Product checkout');
    await screen.findByText('BlueDart');
    expect(screen.queryByText(/Duncit Coin/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-summary')).not.toBeInTheDocument();
  });

  it('shuts Pay with "Coming soon" while the shop is view only', async () => {
    const ordering: MockedResponse = {
      request: { query: POD_SHOP_ORDERING },
      result: { data: { podShopOrdering: { __typename: 'PodShopOrdering', open: false, closed_product_ids: [] } } },
    };
    renderPage([financeMock(), meMock(), couponsMock(), shippingMock(), ordering], [{ meta: meta(), qty: 2 }]);
    await screen.findByText('Product checkout');
    await waitFor(() => expect(screen.getByTestId('checkout-submit')).toHaveTextContent('Coming soon'));
    expect(screen.getByTestId('checkout-submit')).toBeDisabled();
  });

  it("shows the server's GST rate on the bill once Finance has shop rates on", async () => {
    renderPage([financeMock(), meMock(), couponsMock(), shippingMock(), gstMock()], [{ meta: meta(), qty: 2 }]);
    await waitFor(() => expect(screen.getByTestId('product-order-summary-card-gst')).toHaveTextContent('GST (9.5%)'));
    expect(screen.getByTestId('product-order-summary-card-gst')).toHaveTextContent('₹24.30');
  });

  it("keeps the general GST rate when the server's GST cannot be read", async () => {
    const failing: MockedResponse = {
      request: { query: PRODUCT_CHECKOUT_GST, variables: () => true },
      error: new Error('offline'),
    };
    renderPage([financeMock(), meMock(), couponsMock(), shippingMock(), failing], [{ meta: meta(), qty: 2 }]);
    await screen.findByText('BlueDart');
    await waitFor(() => expect(screen.getByTestId('product-order-summary-card-gst')).toHaveTextContent('GST (18%)'));
  });

  it('previews the coupon against the PRODUCT subtotal and pays discounted subtotal + shipping', async () => {
    renderPage(
      [financeMock(), meMock(), couponsMock(), shippingMock(), couponPreviewMock()],
      [
        { meta: meta(), qty: 2 }, // 200
        { meta: meta({ pod_id: 'POD2', pod_title: 'Beach Bash', product_id: 'b', product_name: 'Beta Mug', unit_cost: 50 }), qty: 1 }, // 50
      ],
    );
    await screen.findByText('Product checkout');
    // Wait for the live quote (shipping 80) so the Pay total includes delivery.
    await screen.findByText('BlueDart');
    fireEvent.click(screen.getByTestId('checkout-row-coupon'));
    fireEvent.change(screen.getByLabelText('Coupon code', { selector: 'input' }), { target: { value: 'SAVE10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    // The strict-variables mock only matches amount=250 (the product subtotal).
    expect(await screen.findByText('SAVE10 applied')).toBeInTheDocument();
    // Pay = discounted subtotal (225) + shipping (80) — never final_total alone.
    // By test id: the page stays aria-hidden until the coupon sheet has closed.
    expect(screen.getByTestId('checkout-submit')).toHaveTextContent('Pay ₹305.00');
  });

  it('completes a dummy payment, clears the WHOLE cart, then routes to order history', async () => {
    renderPage(
      [financeMock(), meMock(), couponsMock(), shippingMock(), dummyMock()],
      [
        { meta: meta(), qty: 2 },
        { meta: meta({ pod_id: 'POD2', pod_title: 'Beach Bash', product_id: 'b', product_name: 'Beta Mug' }), qty: 1 },
      ],
    );
    await screen.findByText('Product checkout');
    const payButton = await screen.findByRole('button', { name: /^pay/i });
    await waitFor(() => expect(payButton).not.toBeDisabled());
    fireEvent.click(payButton);
    expect(await screen.findByText('Payment successful')).toBeInTheDocument();
    // The success screen routes the buyer to their product orders (not pod history).
    fireEvent.click(screen.getByRole('button', { name: /my orders/i }));
    expect(screen.getByText('ORDERS')).toBeInTheDocument();
    // EVERY pod's lines are cleared from the cart after the one payment.
    expect(JSON.parse(localStorage.getItem('mweb_cart_lines') ?? '[]')).toHaveLength(0);
  });
});
