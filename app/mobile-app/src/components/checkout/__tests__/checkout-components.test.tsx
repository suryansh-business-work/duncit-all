import { Modal, View } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { CheckoutSuccess, OrderSummary, VenueChargesSheet } from '@/components/checkout';
import { renderWithProviders } from '@/utils/test-utils';
import type { CheckoutBreakup } from '@/utils/checkout-math';

const breakup: CheckoutBreakup = {
  subtotal: 100,
  fee: 10,
  gst: 20,
  total: 130,
  currency: '₹',
  feePct: 10,
  gstPct: 18,
};

describe('OrderSummary', () => {
  it('renders the pod + the inclusive breakup', () => {
    renderWithProviders(
      <OrderSummary
        pod={
          {
            id: 'p1',
            pod_title: 'Sunset Pod',
            pod_date_time: '2026-06-10T10:00:00Z',
            zone_name: 'Kothrud',
            pod_images_and_videos: [{ url: 'http://i', type: 'IMAGE' }],
          } as never
        }
        breakup={breakup}
      />,
    );
    expect(screen.getByText('Sunset Pod')).toBeOnTheScreen();
    expect(screen.getByTestId('order-summary-amount')).toHaveTextContent('₹130.00');
    // The tax lines are behind their row, which names what it holds.
    expect(screen.getByTestId('checkout-row-price-subtitle')).toHaveTextContent(
      'Subtotal (excl. GST), GST (18%)',
    );
    fireEvent.press(screen.getByTestId('checkout-row-price'));
    expect(screen.getByTestId('order-summary-gst')).toHaveTextContent('GST (18%)₹20.00');
    expect(screen.getByTestId('price-details-total')).toHaveTextContent('Total payable₹130.00');
  });

  it('takes the ticket price apart: pod, platform fee and GST, all inside the total', () => {
    const pod = { id: 'p1', pod_title: 'Pod', pod_images_and_videos: [] } as never;
    const paid: CheckoutBreakup = {
      subtotal: 1000,
      fee: 50,
      gst: 180,
      total: 1180,
      currency: '₹',
      feePct: 5,
      gstPct: 18,
    };
    const view = renderWithProviders(<OrderSummary pod={pod} breakup={paid} />);
    expect(screen.getByText('Your ticket price of ₹1180.00 includes')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('checkout-row-included'));
    expect(screen.getByTestId('included-pod-price')).toHaveTextContent('Pod price₹950.00');
    expect(screen.getByTestId('included-platform-fee')).toHaveTextContent(
      'Platform fee (5%)₹50.00',
    );
    expect(screen.getByTestId('included-gst')).toHaveTextContent('GST (18%)₹180.00');
    expect(screen.getByTestId('order-summary-amount')).toHaveTextContent('₹1180.00');

    view.rerender(
      <OrderSummary pod={pod} breakup={{ ...paid, gst: 0, gstPct: 0, subtotal: 1180, fee: 59 }} />,
    );
    expect(screen.getByTestId('included-pod-price')).toHaveTextContent('Pod price₹1121.00');
    expect(screen.queryByTestId('included-gst')).toBeNull();

    view.rerender(<OrderSummary pod={pod} breakup={{ ...paid, fee: 0, feePct: 0 }} />);
    expect(screen.queryByTestId('order-summary-included')).toBeNull();
  });

  it('shows the ticket date without a zone when the pod has no zone_name', () => {
    renderWithProviders(
      <OrderSummary
        pod={
          {
            id: 'p1',
            pod_title: 'Sunset Pod',
            pod_date_time: '2026-06-10T10:00:00Z',
            pod_images_and_videos: [],
          } as never
        }
        breakup={breakup}
      />,
    );
    // Membership only — a single "Subtotal" row, never a product breakdown.
    fireEvent.press(screen.getByTestId('checkout-row-price'));
    expect(screen.getByText('Subtotal (excl. GST)')).toBeOnTheScreen();
    // Nothing deducted, so there is no separate taxable-value line.
    expect(screen.queryByText('Taxable value')).toBeNull();
  });

  it('shows the multiplier and round-off, and no details row when the ticket says it all', () => {
    const pod = { id: 'p1', pod_title: 'Pod', pod_images_and_videos: [] } as never;
    const untaxed: CheckoutBreakup = { ...breakup, gst: 0, gstPct: 0, fee: 0, feePct: 0 };
    const view = renderWithProviders(<OrderSummary pod={pod} breakup={untaxed} />);
    expect(screen.queryByTestId('checkout-row-price')).toBeNull();

    view.rerender(
      <OrderSummary pod={pod} breakup={untaxed} seats={2} unitAmount={65} roundOff={0.4} />,
    );
    expect(screen.getByTestId('order-summary-seats')).toHaveTextContent('Pod booking · 2 seats');
    fireEvent.press(screen.getByTestId('checkout-row-price'));
    expect(screen.getByTestId('order-summary-round-off')).toHaveTextContent('+ ₹0.40', {
      exact: false,
    });
  });

  it('adds the rented items to the total and lists their rows above it', () => {
    renderWithProviders(
      <OrderSummary
        pod={{ id: 'p1', pod_title: 'Pod', pod_images_and_videos: [] } as never}
        breakup={breakup}
        rentals={{ rows: <View testID="rent-row" />, total: 100 }}
      />,
    );
    expect(screen.getByTestId('rent-row')).toBeOnTheScreen();
    expect(screen.getByTestId('order-summary-amount')).toHaveTextContent('₹230.00');
  });

  it('tolerates a pod with no image/date', () => {
    renderWithProviders(
      <OrderSummary
        pod={{ id: 'p1', pod_title: 'Bare', pod_images_and_videos: [] } as never}
        breakup={breakup}
      />,
    );
    expect(screen.getByText('Bare')).toBeOnTheScreen();
    // No place_charges → the venue-charges row is hidden.
    expect(screen.queryByTestId('venue-charges-row')).toBeNull();
  });

  it('shows venue charges (pay at venue), sums them, and opens/closes the info sheet', () => {
    renderWithProviders(
      <OrderSummary
        pod={
          {
            id: 'p1',
            pod_title: 'Sunset Pod',
            pod_images_and_videos: [],
            place_charges: [
              { label: 'Entry fee', amount: 100, note: 'Paid at the gate', is_mandatory: true },
              { label: 'Table charge', amount: 50, note: null, is_mandatory: false },
            ],
          } as never
        }
        breakup={breakup}
      />,
    );
    // The venue line is shown separately, marked pay-at-venue (NOT in Total payable).
    expect(screen.getByTestId('venue-charges-row')).toBeOnTheScreen();
    // 100 + 50 = ₹150.00 on the row, with where it is paid.
    expect(screen.getByTestId('venue-charges-info-subtitle')).toHaveTextContent(
      '₹150.00 · Payable directly at the venue',
    );
    const openSheets = () =>
      screen.UNSAFE_getAllByType(Modal).filter((modal) => modal.props.visible);
    // The row opens the explainer sheet with the spec copy + itemisation.
    fireEvent.press(screen.getByTestId('venue-charges-info'));
    expect(openSheets()).toHaveLength(1);
    expect(
      screen.getByText('Charges paid directly to the venue, not to Duncit.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Entry fee')).toBeOnTheScreen();
    expect(screen.getByText('Paid at the gate')).toBeOnTheScreen();
    expect(screen.getByText('Table charge')).toBeOnTheScreen();
    expect(screen.getAllByTestId('place-charge-tag')).toHaveLength(2);
    expect(screen.getByText('Total venue charges')).toBeOnTheScreen();
    // The summed total heads the sheet's list; per-charge ₹50 is unique.
    expect(screen.getByText('₹150.00')).toBeOnTheScreen();
    expect(screen.getByText('₹50.00')).toBeOnTheScreen();
    // Close button dismisses the sheet (Modal flips back to hidden).
    fireEvent.press(screen.getByTestId('venue-charges-sheet-close'));
    expect(openSheets()).toHaveLength(0);
  });
});

describe('VenueChargesSheet', () => {
  const charges = [
    { label: 'Entry fee', amount: 100, note: 'Paid at the gate' },
    { label: 'Table charge', amount: 50, note: null },
  ];

  it('dismisses via both the close button and the backdrop', () => {
    const onClose = jest.fn();
    const { rerender } = renderWithProviders(
      <VenueChargesSheet open charges={charges} currency="₹" onClose={onClose} />,
    );
    fireEvent.press(screen.getByTestId('venue-charges-sheet-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
    rerender(<VenueChargesSheet open charges={charges} currency="₹" onClose={onClose} />);
    fireEvent.press(screen.getByTestId('venue-charges-sheet-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('CheckoutSuccess', () => {
  const payment = {
    id: 'pay1',
    invoice_no: 'INV-1',
    total: 130,
    currency_symbol: '₹',
    status: 'SUCCESS',
    paid_at: '2026-06-06T10:00:00Z',
    created_at: '2026-06-06T10:00:00Z',
  } as never;

  it('shows the receipt and fires navigation', () => {
    const onHome = jest.fn();
    const onProfile = jest.fn();
    renderWithProviders(
      <CheckoutSuccess
        payment={payment}
        onDownloadInvoice={jest.fn().mockResolvedValue(undefined)}
        onHome={onHome}
        onProfile={onProfile}
      />,
    );
    // The heading, with the muted overline above it.
    expect(screen.getByRole('heading', { name: 'Payment successful' })).toBeOnTheScreen();
    expect(screen.getByTestId('success-overline')).toHaveTextContent('You are in');
    expect(screen.getByText('₹130.00')).toBeOnTheScreen();
    // Defaults to the pod-bookings label when no profileLabel is given.
    expect(screen.getByText('My bookings')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('success-home'));
    fireEvent.press(screen.getByTestId('success-profile'));
    expect(onHome).toHaveBeenCalled();
    expect(onProfile).toHaveBeenCalled();
  });

  it('shows a custom profile label (product checkout routes to My orders)', () => {
    renderWithProviders(
      <CheckoutSuccess
        payment={payment}
        onDownloadInvoice={jest.fn().mockResolvedValue(undefined)}
        onHome={jest.fn()}
        onProfile={jest.fn()}
        profileLabel="My orders"
      />,
    );
    expect(screen.getByText('My orders')).toBeOnTheScreen();
    expect(screen.queryByText('My bookings')).toBeNull();
  });

  it('downloads the invoice and surfaces a failure', async () => {
    const onDownloadInvoice = jest.fn().mockRejectedValueOnce(new Error('no invoice'));
    renderWithProviders(
      <CheckoutSuccess
        payment={payment}
        onDownloadInvoice={onDownloadInvoice}
        onHome={jest.fn()}
        onProfile={jest.fn()}
      />,
    );
    fireEvent.press(screen.getByTestId('download-invoice'));
    await waitFor(() =>
      expect(screen.getByTestId('invoice-error')).toHaveTextContent('no invoice'),
    );
  });

  it('downloads the ticket when provided and surfaces a failure', async () => {
    const onDownloadTicket = jest
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('no ticket'));
    renderWithProviders(
      <CheckoutSuccess
        payment={payment}
        onDownloadInvoice={jest.fn().mockResolvedValue(undefined)}
        onDownloadTicket={onDownloadTicket}
        onHome={jest.fn()}
        onProfile={jest.fn()}
      />,
    );
    fireEvent.press(screen.getByTestId('download-ticket'));
    await waitFor(() => expect(onDownloadTicket).toHaveBeenCalled());
    fireEvent.press(screen.getByTestId('download-ticket'));
    await waitFor(() => expect(screen.getByTestId('invoice-error')).toHaveTextContent('no ticket'));
  });

  it('hides the ticket button when no ticket handler is given', () => {
    renderWithProviders(
      <CheckoutSuccess
        payment={payment}
        onDownloadInvoice={jest.fn()}
        onHome={jest.fn()}
        onProfile={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('download-ticket')).toBeNull();
    // No pod / place_charges → the pay-at-venue reminder is hidden.
    expect(screen.queryByTestId('success-venue-note')).toBeNull();
  });

  it('reminds the buyer about venue charges payable at the venue', () => {
    renderWithProviders(
      <CheckoutSuccess
        payment={payment}
        pod={
          {
            id: 'p1',
            pod_title: 'Sunset Pod',
            place_charges: [
              { label: 'Entry fee', amount: 100, note: null },
              { label: 'Table charge', amount: 50, note: null },
            ],
          } as never
        }
        onDownloadInvoice={jest.fn()}
        onHome={jest.fn()}
        onProfile={jest.fn()}
      />,
    );
    expect(screen.getByTestId('success-venue-note')).toBeOnTheScreen();
    // ₹150.00 (100 + 50) is unique here — the receipt total is ₹130.00.
    expect(
      screen.getByText(/Venue charges ₹150\.00 are payable directly at\s+the venue\./),
    ).toBeOnTheScreen();
  });

  it('hides the invoice button for a paid receipt with no invoice handler', () => {
    renderWithProviders(
      <CheckoutSuccess payment={payment} onHome={jest.fn()} onProfile={jest.fn()} />,
    );
    expect(screen.getByText('Amount paid')).toBeOnTheScreen();
    expect(screen.queryByTestId('download-invoice')).toBeNull();
  });

  // A FREE pod's instant join lands here with nothing paid.
  describe('free join (no payment)', () => {
    const freePod = {
      id: 'p1',
      pod_title: 'Free Jam',
      place_charges: [{ label: 'Entry fee', amount: 100, note: null }],
    } as never;

    it('confirms the spot without a receipt, invoice or venue-charge note', () => {
      const onDownloadInvoice = jest.fn();
      renderWithProviders(
        <CheckoutSuccess
          payment={null}
          pod={freePod}
          onDownloadInvoice={onDownloadInvoice}
          onHome={jest.fn()}
          onProfile={jest.fn()}
        />,
      );
      expect(screen.getByRole('heading', { name: 'Spot confirmed' })).toBeOnTheScreen();
      expect(screen.getByTestId('success-overline')).toHaveTextContent('You are in');
      expect(screen.getByText(/This pod is free, so there is nothing to pay\./)).toBeOnTheScreen();
      expect(screen.queryByText('Payment successful')).toBeNull();
      expect(screen.queryByText('Amount paid')).toBeNull();
      expect(screen.queryByTestId('download-invoice')).toBeNull();
      // The pod carries venue charges, but nothing was paid — no pay-at-venue note.
      expect(screen.queryByTestId('success-venue-note')).toBeNull();
      expect(screen.getByTestId('confirmation-pod')).toBeOnTheScreen();
      expect(onDownloadInvoice).not.toHaveBeenCalled();
    });

    it('still offers the ticket download and the way home', async () => {
      const onDownloadTicket = jest.fn().mockResolvedValue(undefined);
      const onHome = jest.fn();
      renderWithProviders(
        <CheckoutSuccess
          payment={null}
          pod={freePod}
          onDownloadTicket={onDownloadTicket}
          onHome={onHome}
          onProfile={jest.fn()}
        />,
      );
      fireEvent.press(screen.getByTestId('download-ticket'));
      await waitFor(() => expect(onDownloadTicket).toHaveBeenCalledTimes(1));
      fireEvent.press(screen.getByTestId('success-home'));
      expect(onHome).toHaveBeenCalledTimes(1);
    });
  });
});

describe('OrderSummary — GST rows', () => {
  const pod = { id: 'p1', pod_title: 'Sunset Pod', pod_images_and_videos: [] } as never;
  const coupon = [{ key: 'coupon', label: 'Coupon SAVE10', amount: 10 }];

  it('shows no tax rows at all while no GST is charged, only the discount and the total (mWeb twin)', () => {
    const untaxed: CheckoutBreakup = {
      subtotal: 120,
      fee: 0,
      gst: 0,
      total: 120,
      currency: '₹',
      feePct: 0,
      gstPct: 0,
    };
    renderWithProviders(
      <OrderSummary pod={pod} breakup={untaxed} grossTotal={130} discounts={coupon} />,
    );
    fireEvent.press(screen.getByTestId('checkout-row-price'));
    expect(screen.queryByTestId('order-summary-gst')).toBeNull();
    expect(screen.queryByText(/GST/)).toBeNull();
    expect(screen.queryByText('Taxable value')).toBeNull();
    // Named on the price details row, and again on its line inside.
    expect(screen.getAllByText('Coupon SAVE10')).toHaveLength(2);
    expect(screen.getByTestId('order-summary-amount')).toHaveTextContent('₹120.00');
  });

  it('with GST charged, a discount comes off the value before tax and the taxable value is shown', () => {
    renderWithProviders(
      <OrderSummary pod={pod} breakup={breakup} grossTotal={142} discounts={coupon} />,
    );
    fireEvent.press(screen.getByTestId('checkout-row-price'));
    expect(screen.getByText('Subtotal (excl. GST)')).toBeOnTheScreen();
    expect(screen.getByText('Taxable value')).toBeOnTheScreen();
    expect(screen.getByTestId('order-summary-gst')).toBeOnTheScreen();
  });
});
