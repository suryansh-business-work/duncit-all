import { screen, within } from '@testing-library/react-native';

import { OfferPayoutAnswer, payoutRefused } from '@/components/venue-offer/OfferPayoutAnswer';
import { OfferPayoutView } from '@/components/venue-offer/OfferPayoutView';
import { renderWithProviders } from '@/utils/test-utils';

const payout = {
  min: { paid_guests: 8, amount: 916 },
  max: { paid_guests: 19, amount: 2136 },
};

describe('OfferPayoutView', () => {
  it("shows the reader's own Sure payout and Max payout as two cards, privately, with the range as its label", () => {
    renderWithProviders(<OfferPayoutView payout={payout} />);
    expect(screen.getByText('Your payout')).toBeOnTheScreen();
    expect(screen.getByText('Only you can see this.')).toBeOnTheScreen();
    expect(screen.getByTestId('offer-payout-range')).toHaveProp(
      'aria-label',
      '₹916 min / ₹2,136 max',
    );
    const sure = screen.getByTestId('offer-payout-min');
    expect(within(sure).getByText('Sure payout')).toBeOnTheScreen();
    expect(within(sure).getByText('₹916')).toBeOnTheScreen();
    expect(within(sure).getByText('at 8 paid guests')).toBeOnTheScreen();
    const most = screen.getByTestId('offer-payout-max');
    expect(within(most).getByText('Max payout')).toBeOnTheScreen();
    expect(within(most).getByText('₹2,136')).toBeOnTheScreen();
    expect(within(most).getByText('when all 19 seats sell')).toBeOnTheScreen();
    // The sure card is tinted, the max card plain.
    expect(sure.props.style).not.toEqual(most.props.style);
  });

  it('shows one Sure payout card when both ends are the same money', () => {
    renderWithProviders(
      <OfferPayoutView
        payout={{ min: { paid_guests: 4, amount: 7000 }, max: { paid_guests: 19, amount: 7000 } }}
      />,
    );
    expect(within(screen.getByTestId('offer-payout-min')).getByText('₹7,000')).toBeOnTheScreen();
    expect(screen.queryByTestId('offer-payout-max')).toBeNull();
  });

  it('says it is working the payout out while it has none', () => {
    renderWithProviders(<OfferPayoutView payout={null} loading testID="p" />);
    expect(screen.getByTestId('p-loading')).toHaveTextContent('Working out your payout…');
    expect(screen.queryByTestId('p')).toBeNull();
  });

  it('shows nothing with no payout and nothing on its way', () => {
    renderWithProviders(<OfferPayoutView payout={undefined} testID="p" />);
    expect(screen.queryByTestId('p')).toBeNull();
    expect(screen.queryByTestId('p-loading')).toBeNull();
  });

  it('shows a loss at the minimum as it is, not as a payout', () => {
    renderWithProviders(
      <OfferPayoutView payout={{ ...payout, min: { paid_guests: 2, amount: -400 } }} />,
    );
    const range = screen.getByTestId('offer-payout-range');
    expect(range).toHaveProp('aria-label', '₹-400 min / ₹2,136 max');
    // A loss reads in the danger colour on a danger tint, unlike a sure payout that pays.
    const lossText = within(range).getByText('₹-400').props.style;
    const lossCard = screen.getByTestId('offer-payout-min').props.style;
    screen.unmount();
    renderWithProviders(<OfferPayoutView payout={payout} />);
    expect(
      within(screen.getByTestId('offer-payout-min')).getByText('₹916').props.style,
    ).not.toEqual(lossText);
    expect(screen.getByTestId('offer-payout-min').props.style).not.toEqual(lossCard);
  });
});

describe('OfferPayoutAnswer', () => {
  const idle = { result: null, error: null, isLoading: false };

  it('shows nothing while no payout is asked', () => {
    renderWithProviders(<OfferPayoutAnswer state={null} testID="a" />);
    expect(screen.queryByTestId('a')).toBeNull();
    expect(screen.queryByTestId('a-problem')).toBeNull();
  });

  it('shows the payout once the server answers yes', () => {
    renderWithProviders(
      <OfferPayoutAnswer state={{ ...idle, result: { ok: true, payout } }} testID="a" />,
    );
    expect(screen.getByTestId('a-range')).toBeOnTheScreen();
    expect(screen.queryByTestId('a-problem')).toBeNull();
  });

  it("puts the server's reason for refusing the terms first", () => {
    renderWithProviders(
      <OfferPayoutAnswer
        state={{ ...idle, result: { ok: false, message: 'You would earn nothing', payout } }}
        testID="a"
      />,
    );
    expect(screen.getByTestId('a-problem')).toHaveTextContent('You would earn nothing');
    expect(screen.getByTestId('a-range')).toBeOnTheScreen();
  });

  it('falls back to a plain failure for a refusal with no reason', () => {
    renderWithProviders(
      <OfferPayoutAnswer state={{ ...idle, result: { ok: false, message: null } }} testID="a" />,
    );
    expect(screen.getByTestId('a-problem')).toHaveTextContent(
      'That did not work. Please try again.',
    );
  });

  it('says why the request failed, and loads while the answer is on its way', () => {
    const { rerender } = renderWithProviders(
      <OfferPayoutAnswer state={{ ...idle, error: 'Network down' }} testID="a" />,
    );
    expect(screen.getByTestId('a-problem')).toHaveTextContent('Network down');
    rerender(<OfferPayoutAnswer state={{ ...idle, isLoading: true }} testID="a" />);
    expect(screen.queryByTestId('a-problem')).toBeNull();
    expect(screen.getByTestId('a-loading')).toBeOnTheScreen();
  });

  it('counts only an answered no as a refusal', () => {
    expect(payoutRefused(null)).toBe(false);
    expect(payoutRefused({ ...idle })).toBe(false);
    expect(payoutRefused({ ...idle, result: { ok: true } })).toBe(false);
    expect(payoutRefused({ ...idle, result: { ok: false } })).toBe(true);
  });
});
