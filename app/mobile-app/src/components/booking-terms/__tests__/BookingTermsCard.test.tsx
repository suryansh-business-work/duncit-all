import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { BookingTermsCard } from '@/components/booking-terms/BookingTermsCard';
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

  it('says paying is agreeing at checkout, and names no time nobody set', async () => {
    request.mockResolvedValue({ bookingTerms: { ...terms, min_guests_checked_at: null } });
    renderWithProviders(<BookingTermsCard podId="p1" spotPrice={500} currency="Rs" atCheckout />);
    expect(await screen.findByTestId('booking-terms-agree')).toBeTruthy();
    expect(screen.getByText(/This pod needs 6 paid guests\. With fewer/)).toBeTruthy();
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
