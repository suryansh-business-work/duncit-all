import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import BookingPriceLabel from '../BookingPriceLabel';

const price = (props: Partial<React.ComponentProps<typeof BookingPriceLabel>> & { pod: object }) => {
  render(<BookingPriceLabel isFree={false} seats={1} priceFormat={(n) => `₹${n}`} {...props} />);
  return screen.getByTestId('pod-price').textContent;
};

describe('BookingPriceLabel', () => {
  it('adds the venue charge once for each seat on a paid pod', () => {
    expect(price({ pod: { pod_amount: 300, mandatory_charges_total: 100 }, seats: 2 })).toBe('₹600 + ₹200 at venue');
  });

  it('drops the venue share to its own line under the ticket price', () => {
    render(
      <BookingPriceLabel pod={{ pod_amount: 300, mandatory_charges_total: 100 }} isFree={false} seats={1} priceFormat={(n) => `₹${n}`} />,
    );
    expect(screen.getByText('+ ₹100 at venue', { normalizer: (text) => text.trim() })).toHaveStyle({ display: 'block' });
  });

  it('never reads plain Free when every guest pays at the venue', () => {
    expect(price({ pod: { pod_amount: 0, mandatory_charges_total: 100 }, isFree: true })).toBe('₹100 at venue');
  });

  it('stays Free or the ticket price when nothing is mandatory', () => {
    expect(price({ pod: { pod_amount: 0 }, isFree: true })).toBe('Free');
  });

  it('prices an amount it cannot read at zero', () => {
    expect(price({ pod: { pod_amount: null, mandatory_charges_total: null } })).toBe('₹0');
  });
});
