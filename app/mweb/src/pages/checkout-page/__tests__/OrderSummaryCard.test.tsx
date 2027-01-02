import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitForElementToBeRemoved, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import OrderSummaryCard from '../OrderSummaryCard';

const breakup = { currency: '₹', total: 1180, gst: 180, gstPct: 18, subtotal: 1000, fee: 0, feePct: 0 };

describe('OrderSummaryCard', () => {
  it('renders pod title, datetime, zone and inclusive GST breakup', () => {
    const pod = {
      pod_title: 'Sunset Yoga',
      pod_date_time: '2026-08-01T10:00:00.000Z',
      zone_name: 'North Zone',
      pod_images_and_videos: [{ url: 'http://img/a.jpg', type: 'IMAGE' }],
    };
    render(<OrderSummaryCard pod={pod} breakup={breakup} />);
    expect(screen.getByText('Sunset Yoga')).toBeInTheDocument();
    // Date/time and zone share one line, joined by a middle dot.
    expect(screen.getByText(/^\S.* · North Zone$/)).toBeInTheDocument();
    expect(screen.getByTestId('order-summary-gst')).toHaveTextContent('GST (18%)₹180.00');
    expect(screen.getByTestId('order-summary-amount')).toHaveTextContent('₹1180.00');
    expect(screen.getByTestId('order-summary-total')).toHaveTextContent('Total payable₹1180.00');
    // The tax lines are behind their row, which names what it holds.
    const row = screen.getByTestId('checkout-row-price');
    expect(row).toHaveTextContent('Price detailsSubtotal (excl. GST), GST (18%)');
    fireEvent.click(row);
    const sheet = screen.getByRole('dialog', { name: /^Price details/ });
    expect(within(sheet).getByText('Ticket price')).toBeInTheDocument();
    expect(within(sheet).getByTestId('price-details-total')).toHaveTextContent('Total payable₹1180.00');
  });

  it('takes the ticket price apart: pod, platform fee and GST, all inside the total', () => {
    const paid = { ...breakup, fee: 50, feePct: 5 };
    const { rerender } = render(<OrderSummaryCard pod={null} breakup={paid} />);
    const row = screen.getByTestId('checkout-row-included');
    expect(row).toHaveTextContent('Your ticket price of ₹1180.00 includesPod price, Platform fee (5%)');
    fireEvent.click(row);
    expect(screen.getByRole('dialog', { name: /^Your ticket price of/ })).toBeInTheDocument();
    expect(screen.getByTestId('included-pod-price')).toHaveTextContent('Pod price₹950.00');
    expect(screen.getByTestId('included-platform-fee')).toHaveTextContent('Platform fee (5%)₹50.00');
    expect(screen.getByTestId('included-gst')).toHaveTextContent('GST (18%)₹180.00');
    expect(screen.getByTestId('order-summary-total')).toHaveTextContent('₹1180.00');

    // No GST is charged: the pod and the fee are the whole price.
    rerender(<OrderSummaryCard pod={null} breakup={{ ...paid, gst: 0, gstPct: 0, subtotal: 1180, fee: 59 }} />);
    expect(screen.getByTestId('included-pod-price')).toHaveTextContent('Pod price₹1121.00');
    expect(screen.queryByTestId('included-gst')).toBeNull();

    // No fee set in Finance: nothing to take apart.
    rerender(<OrderSummaryCard pod={null} breakup={breakup} />);
    expect(screen.queryByTestId('order-summary-included')).toBeNull();
  });

  it('falls back to stateTitle when pod has no title, and renders a video media element', () => {
    const pod = { pod_images_and_videos: [{ url: 'http://vid/a.mp4', type: 'VIDEO' }] };
    const { container } = render(<OrderSummaryCard pod={pod} stateTitle="Fallback Pod" breakup={breakup} />);
    expect(screen.getByText('Fallback Pod')).toBeInTheDocument();
    expect(container.querySelector('video')).toBeInTheDocument();
  });

  it('uses the default "Pod booking" title and shows no datetime/zone/media when pod is empty', () => {
    const { container } = render(<OrderSummaryCard pod={null} breakup={breakup} />);
    expect(screen.getByText('Pod booking')).toBeInTheDocument();
    expect(container.querySelector('img')).not.toBeInTheDocument();
    expect(container.querySelector('video')).not.toBeInTheDocument();
    expect(screen.queryByText('North Zone')).not.toBeInTheDocument();
  });

  it('never renders product rows — pod checkout is membership only', () => {
    // Products are now a separate payment; the pod summary carries no add-on lines.
    const pod = {
      pod_title: 'Pod X',
      product_requests: [{ product_id: 'p1', product_name: 'T-Shirt', unit_cost: 200 }],
    };
    render(<OrderSummaryCard pod={pod} breakup={breakup} />);
    expect(screen.queryByText('Product add-ons')).not.toBeInTheDocument();
    expect(screen.queryByText(/T-Shirt/)).not.toBeInTheDocument();
    // Ticket price equals the whole payable.
    expect(screen.getByTestId('order-summary-total')).toHaveTextContent('₹1180.00');
    expect(screen.getByTestId('order-summary-amount')).toHaveTextContent('₹1180.00');
  });

  it('shows venue charges block and opens/closes the info dialog', async () => {
    const pod = {
      pod_title: 'Pod Y',
      place_charges: [
        { label: 'Parking', amount: 50, note: 'Per car' },
        { label: 'Cleaning', amount: 30 },
      ],
    };
    render(<OrderSummaryCard pod={pod} breakup={breakup} />);
    // The row carries the venue total (50+30) and says where it is paid.
    const row = screen.getByRole('button', { name: /Venue Charges/ });
    expect(row).toHaveTextContent('₹80.00 · Payable directly at the venue');

    fireEvent.click(row);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Parking')).toBeInTheDocument();
    expect(within(dialog).getByText('Per car')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitForElementToBeRemoved(() => screen.queryByRole('dialog'));
  });

  it('has no price details row when the ticket line is the whole story', () => {
    const untaxed = { currency: '₹', total: 1000, gst: 0, gstPct: 0, subtotal: 1000, fee: 0, feePct: 0 };
    render(<OrderSummaryCard pod={{ pod_title: 'Pod U' }} breakup={untaxed} />);
    expect(screen.queryByTestId('checkout-row-price')).not.toBeInTheDocument();
  });

  it('names the booking kind beside the seats, once', () => {
    const { rerender } = render(<OrderSummaryCard pod={{ pod_title: 'Pod K' }} breakup={breakup} seats={2} />);
    expect(screen.getByTestId('order-summary-seats')).toHaveTextContent('Pod booking · 2 seats');
    // With no title of its own the heading already says "Pod booking".
    rerender(<OrderSummaryCard pod={null} breakup={breakup} seats={2} />);
    expect(screen.getByTestId('order-summary-seats')).toHaveTextContent(/^2 seats$/);
  });

  it('renders no venue charges block when place_charges is empty', () => {
    render(<OrderSummaryCard pod={{ pod_title: 'Pod Z', place_charges: [] }} breakup={breakup} />);
    expect(screen.queryByText('Venue Charges')).not.toBeInTheDocument();
  });

  it('shows no tax rows at all while no GST is charged, only the discount and the total', () => {
    const untaxed = { currency: '₹', total: 1000, gst: 0, gstPct: 0, subtotal: 1000, fee: 0, feePct: 0 };
    render(
      <OrderSummaryCard
        pod={{ pod_title: 'Pod Z' }}
        breakup={untaxed}
        grossTotal={1100}
        discounts={[{ key: 'coupon', label: 'Coupon SAVE100', amount: 100 }]}
      />,
    );
    expect(screen.queryByTestId('order-summary-gst')).not.toBeInTheDocument();
    expect(screen.queryByText(/GST/)).not.toBeInTheDocument();
    expect(screen.queryByText('Taxable value')).not.toBeInTheDocument();
    // Named on the price details row, and again on its line inside.
    expect(screen.getAllByText('Coupon SAVE100')).toHaveLength(2);
    expect(screen.getByText('− ₹100.00')).toBeInTheDocument();
    expect(screen.getByTestId('checkout-row-price')).toHaveTextContent('Coupon SAVE100');
    expect(screen.getByTestId('order-summary-total')).toHaveTextContent('₹1000.00');
  });

  it('with GST charged, a discount comes off the value before tax and the taxable value is shown', () => {
    const taxed = { currency: '₹', total: 1062, gst: 162, gstPct: 18, subtotal: 900, fee: 0, feePct: 0 };
    render(<OrderSummaryCard pod={{ pod_title: 'Pod T' }} breakup={taxed} grossTotal={1180} discounts={[{ key: 'coupon', label: 'Coupon', amount: 118 }]} />);
    expect(screen.getByText('Subtotal (excl. GST)')).toBeInTheDocument();
    expect(screen.getByText('Taxable value')).toBeInTheDocument();
    expect(screen.getByTestId('order-summary-gst')).toHaveTextContent('GST (18%)');
    expect(screen.getByTestId('order-summary-gst')).toHaveTextContent('₹162.00');
  });
});
