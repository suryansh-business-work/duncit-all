import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { describe, expect, it } from 'vitest';
import BookingFacts from '../PodHistoryDetails/BookingFacts';
import type { BookingPayment, PodHistoryItem } from '../queries';

const item = { id: 'm1', status: 'JOINED', pod: null } as unknown as PodHistoryItem;

describe('BookingFacts', () => {
  it('falls back to the given date words on a past line with no date of its own', () => {
    render(
      <MockedProvider mocks={[]}>
        <BookingFacts item={item} ticket={null} payment={null} dateText="Date not available" priceCaption="Free pod" past />
      </MockedProvider>,
    );
    expect(screen.getByTestId('ph-summary-date')).toHaveTextContent(/^Date not available · Free pod$/);
    expect(screen.queryByTestId('ph-venue')).not.toBeInTheDocument();
  });

  it('keeps a price on one line and lets the facts move down instead', () => {
    const paid = { total: 125000, currency_symbol: '₹' } as unknown as BookingPayment;
    render(
      <MockedProvider mocks={[]}>
        <BookingFacts item={item} ticket={null} payment={paid} dateText="Date not available" priceCaption="" past={false} />
      </MockedProvider>,
    );
    const price = screen.getByTestId('ph-summary-price');
    expect(price.lastElementChild).toHaveStyle({ whiteSpace: 'nowrap' });
    expect(price.parentElement).toHaveStyle({ flexWrap: 'wrap' });
  });
});
