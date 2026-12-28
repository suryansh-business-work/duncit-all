import { render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { gql } from '@apollo/client';
import { BOOKING_TERMS_SDL } from '@duncit/utils';
import { describe, expect, it, vi } from 'vitest';
import BookingTermsCard from '../BookingTermsCard';

const terms = {
  host_names: ['Asha'],
  venue_name: 'Dek Cafe',
  venue_address: 'Lucknow',
  booked_through: 'Duncit Co',
  booked_through_address: '',
  support_email: '',
  support_phone: '',
  refund_days: 7,
  backout_deduction_pct: 15,
  min_paid_guests: 6,
  min_guests_checked_at: '2027-01-02T11:30:00.000Z' as string | null,
  suppliers: [],
};
const show = (over: Partial<typeof terms>, props: Partial<Parameters<typeof BookingTermsCard>[0]> = {}) => {
  const variableMatcher = vi.fn(() => true);
  render(
    <MockedProvider
      mocks={[
        {
          request: { query: gql(BOOKING_TERMS_SDL), variables: variableMatcher },
          result: { data: { bookingTerms: { ...terms, ...over } } },
        },
      ]}
    >
      <BookingTermsCard podId="p1" spotPrice={500} currency="Rs" {...props} />
    </MockedProvider>,
  );
  return variableMatcher;
};

describe('BookingTermsCard', () => {
  it('shows the refund of one spot, the minimum with its time, and who hosts', async () => {
    const asked = show({});
    expect(await screen.findByTestId('booking-terms-backoutFilled')).toHaveTextContent('For a Rs500.00 spot you get Rs425.00 back.');
    expect(screen.getByTestId('booking-terms-minimum')).toHaveTextContent(/6 paid guests by .*2027/);
    expect(screen.getByTestId('booking-terms-host')).toHaveTextContent('Asha');
    expect(screen.getByTestId('booking-terms-policy')).toHaveAttribute('href', '/policies/refund-cancellation-policy');
    expect(screen.queryByTestId('booking-terms-agree')).toBeNull();
    expect(asked).toHaveBeenCalledWith(expect.objectContaining({ podId: 'p1' }));
  });

  it('says paying is agreeing at checkout, and names no time nobody set', async () => {
    show({ min_guests_checked_at: null }, { atCheckout: true });
    expect(await screen.findByTestId('booking-terms-agree')).toHaveTextContent('By paying, you agree to these terms.');
    expect(screen.getByTestId('booking-terms-minimum')).toHaveTextContent('This pod needs 6 paid guests. With fewer');
  });

  it('gives no back-out rule when no spot is paid for', async () => {
    show({}, { podId: undefined, productIds: ['x'], spotPrice: undefined });
    expect(await screen.findByTestId('booking-terms-bookedThrough')).toHaveTextContent('Duncit Co');
    expect(screen.queryByTestId('booking-terms-backoutUnfilled')).toBeNull();
  });

  it('leaves the page alone when the terms cannot be read', async () => {
    const { container } = render(
      <MockedProvider mocks={[{ request: { query: gql(BOOKING_TERMS_SDL), variables: () => true }, error: new Error('down') }]}>
        <BookingTermsCard podId="p1" spotPrice={500} currency="Rs" />
      </MockedProvider>,
    );
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
