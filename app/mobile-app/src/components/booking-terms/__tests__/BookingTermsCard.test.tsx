import { Modal, Text } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { BookingTermsCard } from '@/components/booking-terms/BookingTermsCard';
import { WithBookingTerms } from '@/components/booking-terms/WithBookingTerms';
import { BeforeYouPay } from '@/components/checkout/BeforeYouPay';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
let mockRefresh: () => void;
jest.mock('@/components/PullToRefresh', () => ({
  useRefreshRegistration: (handler: () => void) => {
    mockRefresh = handler;
  },
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const request = graphqlRequest as unknown as jest.Mock;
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
  min_guests_checked_at: '2027-01-02T11:30:00.000Z',
  suppliers: [],
};

beforeEach(() => {
  jest.clearAllMocks();
  request.mockResolvedValue({ bookingTerms: terms });
});

describe('BookingTermsCard', () => {
  it('shows the refund of one spot, the minimum, the host, and opens the policy', async () => {
    renderWithProviders(<BookingTermsCard podId="p1" spotPrice={500} currency="Rs" />);
    expect(
      await screen.findByText(/For a Rs500(\.00)? spot you get Rs425(\.00)? back\./),
    ).toBeTruthy();
    expect(screen.getByText(/6 paid guests by .*2027/)).toBeTruthy();
    expect(screen.getByText('Asha')).toBeTruthy();
    expect(screen.queryByTestId('booking-terms-agree')).toBeNull();
    fireEvent.press(screen.getByTestId('booking-terms-policy'));
    expect(mockNavigate).toHaveBeenCalledWith('Policy', { slug: 'refund-cancellation-policy' });
  });

  it('asks once for a product order however often it renders, with no back-out rule', async () => {
    const view = renderWithProviders(<BookingTermsCard productIds={['a', 'b']} currency="Rs" />);
    expect(await screen.findByText('Duncit Co')).toBeTruthy();
    view.rerender(<BookingTermsCard productIds={['a', 'b']} currency="Rs" />);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][1]).toEqual({ podId: undefined, productIds: ['a', 'b'] });
    expect(screen.queryByTestId('booking-terms-backoutUnfilled')).toBeNull();
  });

  it('reads the terms again on pull to refresh', async () => {
    const view = renderWithProviders(<BookingTermsCard podId="p1" spotPrice={500} currency="Rs" />);
    expect(await screen.findByText(/within 7 days/)).toBeTruthy();
    request.mockResolvedValue({ bookingTerms: { ...terms, refund_days: 3 } });
    act(() => mockRefresh());
    expect(await screen.findByText(/within 3 days/)).toBeTruthy();
    view.unmount();
  });

  it('logs a failed read and shows nothing', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined as never);
    request.mockRejectedValue(new Error('down'));
    renderWithProviders(<BookingTermsCard podId="p1" spotPrice={500} currency="Rs" />);
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith('booking-terms', 'load', expect.anything()),
    );
    expect(screen.queryByTestId('booking-terms')).toBeNull();
  });
});

describe('BeforeYouPay', () => {
  const show = () =>
    renderWithProviders(
      <WithBookingTerms podId="p1">
        {(read) => (
          <BeforeYouPay terms={read} spotPrice={500} currency="Rs">
            <Text>rented rules</Text>
          </BeforeYouPay>
        )}
      </WithBookingTerms>,
    );

  it('says paying is agreeing, and names no time nobody set', async () => {
    request.mockResolvedValue({ bookingTerms: { ...terms, min_guests_checked_at: null } });
    show();
    fireEvent.press(await screen.findByTestId('checkout-row-before-pay'));
    expect(screen.getByTestId('booking-terms-agree')).toBeTruthy();
    expect(screen.getByText(/This pod needs 6 paid guests\. With fewer/)).toBeTruthy();
    expect(screen.getByText('rented rules')).toBeTruthy();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('shuts the sheet before leaving for the policy', async () => {
    show();
    fireEvent.press(await screen.findByTestId('checkout-row-before-pay'));
    fireEvent.press(screen.getByTestId('booking-terms-policy'));
    expect(mockNavigate).toHaveBeenCalledWith('Policy', { slug: 'refund-cancellation-policy' });
    expect(screen.UNSAFE_getByType(Modal).props.visible).toBe(false);
  });

  it('is absent with nothing to read, and present for rented items alone', () => {
    const view = renderWithProviders(<BeforeYouPay terms={undefined} currency="Rs" />);
    expect(screen.queryByTestId('checkout-row-before-pay')).toBeNull();
    view.rerender(
      <BeforeYouPay terms={undefined} currency="Rs" hasMore>
        <Text>rented rules</Text>
      </BeforeYouPay>,
    );
    fireEvent.press(screen.getByTestId('checkout-row-before-pay'));
    expect(screen.getByText('rented rules')).toBeTruthy();
    expect(screen.queryByTestId('booking-terms-agree')).toBeNull();
    fireEvent.press(screen.getByTestId('checkout-sheet-before-pay-close'));
  });
});
