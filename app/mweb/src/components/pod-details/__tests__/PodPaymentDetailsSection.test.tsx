import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import PodPaymentDetailsSection from '../PodPaymentDetailsSection';

const priceAt = (gstPct: number) => (amount: number) => {
  const gst = Math.round(((amount * gstPct) / (100 + gstPct)) * 100) / 100;
  return { subtotal: amount - gst, fee: 0, feePct: 0, gst, gstPct, total: amount, currency: '₹' };
};

describe('PodPaymentDetailsSection', () => {
  it('shows the GST inside the seat price while GST is charged', () => {
    render(<PodPaymentDetailsSection amount={1180} isFree={false} priceCompute={priceAt(18)} />);
    expect(screen.getByText('GST (18%)')).toBeInTheDocument();
    expect(screen.getByTestId('pod-payment-gst')).toHaveTextContent('₹180.00');
    expect(screen.getByTestId('pod-payment-total')).toHaveTextContent('₹1180.00');
    expect(screen.getByText('Price is inclusive of GST.')).toBeInTheDocument();
  });

  it('shows only the seat price while no GST is charged (native twin)', () => {
    render(<PodPaymentDetailsSection amount={1180} isFree={false} priceCompute={priceAt(0)} />);
    expect(screen.queryByTestId('pod-payment-gst')).not.toBeInTheDocument();
    expect(screen.queryByText(/GST/)).not.toBeInTheDocument();
    expect(screen.getByTestId('pod-payment-total')).toHaveTextContent('₹1180.00');
  });

  it('says a free pod is free to join', () => {
    render(<PodPaymentDetailsSection amount={0} isFree priceCompute={priceAt(18)} />);
    expect(screen.getByTestId('pod-payment-free')).toBeInTheDocument();
  });
});
