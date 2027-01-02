import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';

import { ProductOrderSummary } from '@/components/checkout/ProductOrderSummary';
import { Row } from '@/components/checkout/ProductOrderSummary/SummaryRow';
import type { CartLine } from '@/stores/cart.store';
import type { ProductShippingQuote } from '@/hooks/useProductShippingQuote';
import type { CheckoutBreakup } from '@/utils/checkout-math';
import { renderWithProviders } from '@/utils/test-utils';

const breakup: CheckoutBreakup = {
  subtotal: 100,
  fee: 10,
  gst: 20,
  total: 130,
  currency: '₹',
  feePct: 10,
  gstPct: 18,
};

const lines: CartLine[] = [
  {
    pod_id: 'p1',
    pod_title: 'Sunset Jam',
    club_slug: 'c1',
    product_id: 'a',
    variant_id: '',
    variant_label: '',
    product_name: 'Alpha Tee',
    image_url: '',
    unit_cost: 100,
    quantity: 2,
    max_quantity: 5,
    // 2×100 ≥ 150 → the badge shows.
    free_delivery_above: 150,
  },
  {
    pod_id: 'p1',
    pod_title: 'Sunset Jam',
    club_slug: 'c1',
    product_id: 'a',
    variant_id: 'v1',
    variant_label: 'L / Blue',
    product_name: 'Alpha Tee',
    image_url: '',
    unit_cost: 120,
    quantity: 1,
    max_quantity: 5,
    // 1×120 < 500 → no badge.
    free_delivery_above: 500,
  },
  {
    pod_id: 'p2',
    pod_title: 'Beach Bash',
    club_slug: 'c2',
    product_id: 'b',
    variant_id: '',
    variant_label: '',
    product_name: 'Beta Mug',
    image_url: '',
    unit_cost: 80,
    quantity: 1,
    max_quantity: 3,
    // No threshold → never badges.
    free_delivery_above: null,
  },
];

// Both groups ship from the SAME warehouse but belong to different pods — the
// per-(pod, warehouse) split must render both rows (composite keys).
const quoted: ProductShippingQuote = {
  total: 60,
  currency_symbol: '₹',
  all_quoted: true,
  lines: [
    {
      pod_id: 'p1',
      warehouse_id: 'w1',
      pickup_pincode: '110001',
      courier_name: 'Delhivery',
      charge: 60,
      quoted: true,
      free: false,
      etd: 'Jan 08, 2027',
    },
    {
      pod_id: 'p2',
      warehouse_id: 'w1',
      pickup_pincode: '110001',
      courier_name: 'Xpressbees',
      charge: 0,
      quoted: true,
      free: true,
      etd: '',
    },
  ],
};

function render(over: Partial<ComponentProps<typeof ProductOrderSummary>> = {}) {
  return renderWithProviders(
    <ProductOrderSummary
      lines={lines}
      breakup={breakup}
      subtotal={400}
      quote={null}
      shippingLoading={false}
      pincodeValid={false}
      onInfo={() => {}}
      {...over}
    />,
  );
}

describe('ProductOrderSummary', () => {
  it('lists lines flat (no pod titles) with an info button and the inclusive breakup', () => {
    render();
    expect(screen.getByTestId('product-order-summary')).toBeOnTheScreen();
    // No pod sub-headers — products and pods are separate entities.
    expect(screen.queryByTestId('summary-pod-p1')).toBeNull();
    expect(screen.queryByTestId('summary-pod-p2')).toBeNull();
    expect(screen.getByText('Alpha Tee')).toBeOnTheScreen();
    expect(screen.getByText('Alpha Tee — L / Blue')).toBeOnTheScreen();
    expect(screen.getByText('Beta Mug')).toBeOnTheScreen();
    expect(screen.getByText('Qty 2')).toBeOnTheScreen();
    expect(screen.getAllByText('Qty 1')).toHaveLength(2);
    // Every line has an info button (opens the product details).
    expect(screen.getByTestId('summary-info-p1:a')).toBeOnTheScreen();
    expect(screen.getByText('Subtotal')).toBeOnTheScreen();
    expect(screen.getByText('₹400.00')).toBeOnTheScreen();
    expect(screen.getByText('GST (18%)')).toBeOnTheScreen();
    expect(screen.getByText('₹130.00')).toBeOnTheScreen();
  });

  it('fires onInfo with the line product id when its photo is pressed', () => {
    const onInfo = jest.fn();
    render({ onInfo });
    fireEvent.press(screen.getByTestId('summary-info-p1:a'));
    expect(onInfo).toHaveBeenCalledWith('a');
  });

  it('renders the product photo as the details trigger when the line has an image', () => {
    const onInfo = jest.fn();
    const withImage: CartLine = {
      pod_id: 'p1',
      pod_title: 'Sunset Jam',
      club_slug: 'c1',
      product_id: 'a',
      variant_id: '',
      variant_label: '',
      product_name: 'Alpha Tee',
      image_url: 'https://cdn.duncit.com/tee.jpg',
      unit_cost: 100,
      quantity: 2,
      max_quantity: 5,
      free_delivery_above: 150,
    };
    render({ lines: [withImage], onInfo });
    // The photo (not a placeholder) is shown and is the tap-to-details target.
    expect(screen.getByTestId('summary-thumb-p1:a')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('summary-info-p1:a'));
    expect(onInfo).toHaveBeenCalledWith('a');
  });

  it('badges only the lines whose subtotal reaches their threshold', () => {
    render();
    expect(screen.getByTestId('summary-free-delivery-p1:a')).toBeOnTheScreen();
    expect(screen.queryByTestId('summary-free-delivery-p1:a::v1')).toBeNull();
    expect(screen.queryByTestId('summary-free-delivery-p2:b')).toBeNull();
  });

  it('prompts for a pincode until a valid one is entered (even with a stale quote)', () => {
    render({ pincodeValid: false, quote: quoted });
    expect(screen.getByText('Enter pincode')).toBeOnTheScreen();
    expect(screen.queryByText('Delivery total')).toBeNull();
  });

  it('shows a calculating label while quoting with no quote yet', () => {
    render({ pincodeValid: true, shippingLoading: true, quote: null });
    expect(screen.getByText('Calculating…')).toBeOnTheScreen();
  });

  it('lists one delivery row per warehouse group, labelled by courier only', () => {
    render({ pincodeValid: true, quote: quoted });
    // Charged group: courier name + live charge (the free group adds ₹0, so the
    // delivery total repeats the same ₹60.00). Rows are NEVER pod-prefixed —
    // products and pods are separate entities.
    expect(screen.getByText('Delhivery')).toBeOnTheScreen();
    expect(screen.getAllByText('₹60.00')).toHaveLength(2);
    expect(screen.getByText('Xpressbees')).toBeOnTheScreen();
    expect(screen.queryByText('Sunset Jam — Delhivery')).toBeNull();
    expect(screen.getByText('Free')).toBeOnTheScreen();
    expect(screen.getByText('Delivery total')).toBeOnTheScreen();
    expect(screen.queryByTestId('product-shipping-estimated')).toBeNull();
  });

  it('dates each shipment its courier dated, and no other (mWeb twin)', () => {
    render({ pincodeValid: true, quote: quoted });
    expect(screen.getByTestId('product-delivery-etd-p1:w1')).toHaveTextContent(
      'Courier estimate: Jan 08, 2027',
    );
    expect(screen.queryByTestId('product-delivery-etd-p2:w1')).toBeNull();
  });

  it('marks manual-fallback groups as estimated with the courier fallback label', () => {
    const fallback: ProductShippingQuote = {
      total: 30,
      currency_symbol: '₹',
      all_quoted: false,
      lines: [
        {
          pod_id: null,
          warehouse_id: 'w3',
          pickup_pincode: '560001',
          courier_name: '',
          charge: 30,
          quoted: false,
          free: false,
          etd: '',
        },
      ],
    };
    render({ pincodeValid: true, shippingLoading: true, quote: fallback });
    // A present quote wins over the loading state; the empty courier name falls
    // back to a generic "Delivery" label marked as estimated — and a null pod id
    // never gains a pod prefix even though the cart spans 2 pods. The single
    // manual group is the whole delivery total, so ₹30.00 renders twice.
    expect(screen.getByText('Delivery (estimated)')).toBeOnTheScreen();
    expect(screen.getAllByText('₹30.00')).toHaveLength(2);
    expect(screen.getByTestId('product-shipping-estimated')).toBeOnTheScreen();
  });

  it('falls back to a zero delivery charge for a valid pincode with no quote', () => {
    render({ pincodeValid: true, quote: null });
    expect(screen.getByText('₹0.00')).toBeOnTheScreen();
  });
});

describe('ProductOrderSummary — no GST charged', () => {
  it('shows no GST line while no GST is charged (mWeb twin)', () => {
    render({ breakup: { ...breakup, gst: 0, gstPct: 0, subtotal: 130 } });
    expect(screen.queryByText(/GST/)).toBeNull();
    expect(screen.getByText('Total payable')).toBeOnTheScreen();
  });
});

describe('a summary row', () => {
  it('draws a bold figure larger than an ordinary one', () => {
    renderWithProviders(
      <>
        <Row label="Total" value="₹900" bold />
        <Row label="Subtotal" value="₹800" />
      </>,
    );
    const size = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style).fontSize;
    expect(size('₹900')).toBeGreaterThan(size('₹800'));
    expect(size('Total')).toBeGreaterThan(size('Subtotal'));
  });
});
