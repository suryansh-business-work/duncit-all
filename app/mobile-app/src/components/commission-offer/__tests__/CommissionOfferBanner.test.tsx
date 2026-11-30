import { act, screen, waitFor } from '@testing-library/react-native';

import { CommissionOfferBanner } from '@/components/commission-offer/CommissionOfferBanner';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({ formatDate: (iso: string) => iso.slice(0, 10) }),
}));
const mockRequest = graphqlRequest as jest.Mock;

/** What the banner registers to run on pull-to-refresh: the latest handler is the live one. */
const mockRegistered: (() => void)[] = [];
jest.mock('@/components/PullToRefresh', () => ({
  useRefreshRegistration: (handler: () => void) => mockRegistered.push(handler),
}));

const offer = (over: Record<string, unknown> = {}) => ({
  id: 'm1',
  kind: 'HOST',
  venue_id: null,
  venue_name: '',
  name: 'Diwali zero commission',
  description: 'Our thank-you',
  discount_pct: 100,
  components: ['PLATFORM_FEE', 'HOST_COMMISSION'],
  pods_limit: 5,
  pods_left: 4,
  starts_at: '2026-12-01T00:00:00.000Z',
  ends_at: '2026-12-31T00:00:00.000Z',
  state: 'RUNNING',
  ...over,
});
const answer = (rows: unknown[]) => mockRequest.mockResolvedValue({ myCommissionOffers: rows });

beforeEach(() => {
  mockRequest.mockReset();
  mockRegistered.length = 0;
});

describe('CommissionOfferBanner', () => {
  it('tells a host what Duncit does not charge, on how many pods and until when', async () => {
    answer([offer(), offer({ id: 'm2', kind: 'VENUE', venue_id: 'v1', name: 'Venue week' })]);
    renderWithProviders(<CommissionOfferBanner kind="HOST" inset />);
    const rows = await screen.findAllByTestId('commission-offer-banner-row');
    expect(rows).toHaveLength(1);
    expect(screen.getByText('Diwali zero commission')).toBeOnTheScreen();
    expect(
      screen.getByText(/no platform fee and host commission on your next 4 pods/),
    ).toBeOnTheScreen();
    expect(screen.getByText('Our thank-you')).toBeOnTheScreen();
    expect(screen.getByText(/4 of 5 pods left/)).toHaveTextContent(/Ends 2026-12-31/);
  });

  it('shows a venue only its own offers, and when one starts', async () => {
    answer([
      offer({
        kind: 'VENUE',
        venue_id: 'v1',
        venue_name: 'Arena',
        discount_pct: 40,
        pods_left: 1,
        description: '',
        components: ['VENUE_COMMISSION'],
        state: 'SCHEDULED',
      }),
      offer({ id: 'm3', kind: 'VENUE', venue_id: 'v2' }),
    ]);
    renderWithProviders(<CommissionOfferBanner kind="VENUE" venueId="v1" />);
    expect(await screen.findAllByTestId('commission-offer-banner-row')).toHaveLength(1);
    expect(
      screen.getByText(/40% off Duncit’s venue commission on the next pod at Arena/),
    ).toBeOnTheScreen();
    expect(screen.getByText(/Starts 2026-12-01/)).toBeOnTheScreen();
  });

  it('reads the offers again on pull-to-refresh, so one just given shows without reopening', async () => {
    answer([]);
    renderWithProviders(<CommissionOfferBanner kind="HOST" />);
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('commission-offer-banner')).toBeNull();

    answer([offer()]);
    const refresh = mockRegistered.at(-1);
    await act(async () => refresh?.());
    expect(await screen.findByText('Diwali zero commission')).toBeOnTheScreen();
    expect(mockRequest).toHaveBeenCalledTimes(2);
  });

  it('shows nothing without an offer, and nothing when the read fails', async () => {
    answer([]);
    const { unmount } = renderWithProviders(<CommissionOfferBanner kind="HOST" />);
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('commission-offer-banner')).toBeNull();
    unmount();
    mockRequest.mockRejectedValue(new Error('offline'));
    renderWithProviders(<CommissionOfferBanner kind="HOST" />);
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId('commission-offer-banner')).toBeNull();
  });
});
