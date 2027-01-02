/**
 * Details' "Your payout" (ReviewPayout): the Sure payout and Max payout cards
 * Money showed, again before publishing — only once the server has accepted
 * the terms — with the go-ahead rule and the capacity.
 */
import { screen, within } from '@testing-library/react-native';

import { ReviewPayout } from '@/components/create-pod/ReviewPayout';
import type { VenueQuoteState } from '@/components/create-pod/steps/VenueSlotStep/VenueQuoteCard';
import { VenueOfferParty } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

const payout = {
  side: VenueOfferParty.Host,
  min: { paid_guests: 8, amount: 916 },
  max: { paid_guests: 19, amount: 2136 },
};
type PayoutState = NonNullable<VenueQuoteState['payout']>;
const settled = (result: PayoutState['result']): PayoutState => ({
  result,
  error: null,
  isLoading: false,
});

describe('ReviewPayout', () => {
  it('shows the Sure payout and Max payout cards the server worked out', () => {
    renderWithProviders(<ReviewPayout payout={settled({ ok: true, message: null, payout })} />);
    expect(
      within(screen.getByTestId('create-pod-review-payout-min')).getByText('Sure payout'),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('create-pod-review-payout-min')).getByText('₹916'),
    ).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('create-pod-review-payout-max')).getByText('₹2,136'),
    ).toBeOnTheScreen();
  });

  it('says the pod goes ahead at the minimum paid guests, and what the capacity is', () => {
    const result = settled({ ok: true, message: null, payout });
    renderWithProviders(<ReviewPayout payout={result} minPaidGuests={8} />);
    expect(screen.getByTestId('create-pod-review-payout-confirms')).toHaveTextContent(
      'Pod goes ahead at 8 paid guests. Your seat does not count.',
    );
    expect(screen.getByTestId('create-pod-review-payout-capacity')).toHaveTextContent(
      'Capacity: 19 paid guests + you',
    );
  });

  it('names no go-ahead rule without a minimum paid guests', () => {
    renderWithProviders(<ReviewPayout payout={settled({ ok: true, message: null, payout })} />);
    expect(screen.queryByTestId('create-pod-review-payout-confirms')).toBeNull();
    expect(screen.getByTestId('create-pod-review-payout-capacity')).toBeOnTheScreen();
  });

  it('shows nothing while no payout is asked — another pod, or the host’s own venue', () => {
    renderWithProviders(<ReviewPayout payout={null} />);
    expect(screen.queryByTestId('create-pod-review-payout')).toBeNull();
  });

  it('shows nothing while the answer is on its way', () => {
    renderWithProviders(<ReviewPayout payout={{ result: null, error: null, isLoading: true }} />);
    expect(screen.queryByTestId('create-pod-review-payout')).toBeNull();
  });

  it('shows nothing when the server refused the terms, even with a payout attached', () => {
    renderWithProviders(
      <ReviewPayout payout={settled({ ok: false, message: 'You would earn nothing', payout })} />,
    );
    expect(screen.queryByTestId('create-pod-review-payout')).toBeNull();
  });

  it('shows nothing when the server accepted the terms but priced no payout', () => {
    renderWithProviders(
      <ReviewPayout payout={settled({ ok: true, message: null, payout: null })} />,
    );
    expect(screen.queryByTestId('create-pod-review-payout')).toBeNull();
  });
});
