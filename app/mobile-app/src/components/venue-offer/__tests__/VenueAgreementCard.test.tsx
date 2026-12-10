import { Linking } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { VenueAgreementCard } from '@/components/venue-offer/VenueAgreementCard';
import { renderWithProviders } from '@/utils/test-utils';
import { agreementView } from '@/utils/venue-offer-fixture';

const card = 'venue-agreement-card';

describe('VenueAgreementCard', () => {
  it('shows both ticks, the number, the key numbers, the rule and the private payout', () => {
    renderWithProviders(<VenueAgreementCard agreement={agreementView()} />);
    expect(screen.getByText('Terms agreed')).toBeOnTheScreen();
    expect(screen.getByText('Host agreed')).toBeOnTheScreen();
    expect(screen.getByText('Venue agreed')).toBeOnTheScreen();
    expect(screen.getByText('Agreement AGR-000042')).toBeOnTheScreen();
    expect(screen.queryByTestId(`${card}-auto`)).toBeNull();
    expect(screen.getByTestId('venue-agreement-venue-cost')).toHaveTextContent('₹6,600');
    expect(screen.getByTestId('venue-agreement-ticket')).toHaveTextContent('₹500');
    expect(screen.getByTestId('venue-agreement-guests')).toHaveTextContent('8 to 19');
    expect(screen.getByTestId('venue-agreement-cutoff')).toHaveTextContent(/.+/);
    expect(screen.getByTestId(`${card}-rule`)).toHaveTextContent(
      /^Fewer than 8 paid guests by .+: the pod is cancelled and every guest gets a full refund\.$/,
    );
    expect(screen.getByTestId(`${card}-payout-range`)).toHaveProp(
      'aria-label',
      '₹916 min / ₹2,136 max',
    );
    expect(screen.getByTestId(`${card}-state`)).toHaveTextContent('Waiting for the booking cutoff');
    expect(screen.getByText('A copy was sent to your email and WhatsApp.')).toBeOnTheScreen();
  });

  it('says when the offer was booked automatically, and leaves out a free ticket', () => {
    renderWithProviders(
      <VenueAgreementCard agreement={agreementView({ auto_accepted: true, ticket_price: 0 })} />,
    );
    expect(screen.getByTestId(`${card}-auto`)).toHaveTextContent(
      'Booked automatically — the offer met the venue’s minimums.',
    );
    expect(screen.queryByTestId('venue-agreement-ticket')).toBeNull();
  });

  it('names the go-ahead count alone when there is no cutoff', () => {
    renderWithProviders(
      <VenueAgreementCard agreement={agreementView({ booking_cutoff_at: null })} />,
    );
    expect(screen.queryByTestId('venue-agreement-cutoff')).toBeNull();
    expect(screen.getByTestId(`${card}-rule`)).toHaveTextContent(
      'Pod goes ahead at 8 paid guests. Your seat does not count.',
    );
  });

  it('runs with any number of guests when there is no minimum — simply booked', () => {
    renderWithProviders(
      <VenueAgreementCard agreement={agreementView({ min_paid_guests: null })} />,
    );
    expect(screen.getByTestId(`${card}-rule`)).toHaveTextContent(
      'No minimum — the pod runs with any number of guests.',
    );
    expect(screen.getByTestId(`${card}-state`)).toHaveTextContent('Booked');
  });

  it('shows where it ended: going ahead, or cancelled with guests refunded', () => {
    const { rerender } = renderWithProviders(
      <VenueAgreementCard agreement={agreementView({ outcome: 'CONFIRMED' })} testID="a" />,
    );
    const going = screen.getByTestId('a-state');
    expect(going).toHaveTextContent('Going ahead');
    const goingStyle = going.props.style;
    rerender(<VenueAgreementCard agreement={agreementView({ outcome: 'CANCELLED' })} testID="a" />);
    const cancelled = screen.getByTestId('a-state');
    expect(cancelled).toHaveTextContent('Cancelled — guests refunded');
    expect(cancelled.props.style).not.toEqual(goingStyle);
  });

  it('opens the signed contract', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderWithProviders(<VenueAgreementCard agreement={agreementView()} />);
    expect(screen.getByTestId(`${card}-pdf`)).toHaveTextContent(/View contract \(PDF\)/);
    await act(async () => {
      fireEvent.press(screen.getByTestId(`${card}-pdf`));
    });
    expect(open).toHaveBeenCalledWith('https://api.duncit.com/agreements/AGR-000042.pdf?sig=abc');
    open.mockRestore();
  });

  it('offers no contract button before the PDF exists', () => {
    renderWithProviders(<VenueAgreementCard agreement={agreementView({ pdf_url: '' })} />);
    expect(screen.queryByTestId(`${card}-pdf`)).toBeNull();
  });
});
