import { screen } from '@testing-library/react-native';

import type { DashboardVenue } from '@/hooks/useStudioDashboards';
import { VenueStatus } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';
import { STUDIO_APP_IDS } from '@/studio/variant/studioVariants';

import type { StudioEarnings } from '../earnings/useStudioEarnings';
import { HIGHLIGHTS } from '../highlights';
import { BrandHighlights } from '../highlights/BrandHighlights';
import { ClubHighlights } from '../highlights/ClubHighlights';
import type { HighlightsProps } from '../highlights/HighlightsSection';
import { HostHighlights } from '../highlights/HostHighlights';
import { VenueHighlights } from '../highlights/VenueHighlights';
import type { DashboardWindow } from '@/components/dashboard-period/dashboardPeriod';

let mockHost: {
  stats: { upcoming: number };
  wallet: { balance: number; currency_symbol: string } | null;
  earnings: { pending_amount: number; currency_symbol: string } | null;
};
let mockVenueStats = { pending_requests: 2, booked_slots: 6, booked_earning: 4500 };
let mockKpis: {
  total_pods: number;
  total_bookings: number;
  fill_rate: number;
  new_followers: number;
} | null;
let mockProductsVisible = true;
let mockProducts: { available_count: number }[] = [];
let mockVenueEvents: { events_conducted: number; upcoming: number; ongoing: number } | null;
const mockVenueEventsFor = jest.fn();
const mockVenueStatsFor = jest.fn();
const mockKpisFor = jest.fn();
const mockEcommDashboard = jest.fn();

jest.mock('@/hooks/useHostDashboard', () => ({ useHostDashboard: () => mockHost }));
jest.mock('@/hooks/useVenueOwnerStats', () => ({
  useVenueOwnerStats: (venueId: string | null) => {
    mockVenueStatsFor(venueId);
    return { stats: mockVenueStats };
  },
}));
jest.mock('../highlights/useVenueEvents', () => ({
  useVenueEvents: (venueId: string | null) => {
    mockVenueEventsFor(venueId);
    return mockVenueEvents;
  },
}));
jest.mock('@/components/venue-pricing/UpcomingBookingsCard', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    UpcomingBookingsCard: ({ venueId }: { venueId: string }) => (
      <Text testID="upcoming-bookings">{venueId}</Text>
    ),
  };
});
jest.mock('../highlights/useClubKpis', () => ({
  useClubKpis: (window: unknown) => {
    mockKpisFor(window);
    return mockKpis;
  },
}));
jest.mock('@/hooks/useProductVisibility', () => ({
  useProductVisibility: () => ({ visible: mockProductsVisible }),
}));
jest.mock('@/hooks/useStudioDashboards', () => ({
  useEcommDashboard: (visible: boolean) => {
    mockEcommDashboard(visible);
    return { products: mockProducts };
  },
}));

const WINDOW: DashboardWindow = {
  from: 'a',
  to: 'b',
  days: { from: '2026-09-01', to: '2026-11-30' },
};
const EARNED: StudioEarnings = { currency: '₹', total: 9000, bars: [], pods: 4 };
const VENUE = { id: 'v1', status: 'APPROVED' } as DashboardVenue;
const props = (over: Partial<HighlightsProps> = {}): HighlightsProps => ({
  window: WINDOW,
  earnings: EARNED,
  venue: null,
  ...over,
});
const value = (id: string) => screen.getByTestId(`${id}-value`);

beforeEach(() => {
  jest.clearAllMocks();
  mockHost = {
    stats: { upcoming: 3 },
    wallet: { balance: 1250, currency_symbol: '₹' },
    earnings: { pending_amount: 800, currency_symbol: '₹' },
  };
  mockVenueStats = { pending_requests: 2, booked_slots: 6, booked_earning: 4500 };
  mockVenueEvents = { events_conducted: 0, upcoming: 3, ongoing: 1 };
  mockKpis = { total_pods: 14, total_bookings: 120, fill_rate: 0.756, new_followers: 9 };
  mockProductsVisible = true;
  mockProducts = [{ available_count: 4 }, { available_count: 0 }, { available_count: 1 }];
});

describe('HIGHLIGHTS', () => {
  it('gives every studio but Gig Jobs its own block', () => {
    expect(Object.keys(HIGHLIGHTS).sort()).toEqual(
      STUDIO_APP_IDS.filter((id) => id !== 'gig').sort(),
    );
    expect(HIGHLIGHTS).toEqual({
      venue: VenueHighlights,
      host: HostHighlights,
      club: ClubHighlights,
      brand: BrandHighlights,
    });
  });
});

describe('VenueHighlights', () => {
  it('shows the picked venue’s events, requests, booked slots and their value, with a hint under each', () => {
    renderWithProviders(<VenueHighlights {...props({ venue: VENUE })} />);
    expect(mockVenueStatsFor).toHaveBeenCalledWith('v1');
    expect(screen.getByText('Key numbers')).toBeTruthy();
    expect(mockVenueEventsFor).toHaveBeenCalledWith('v1');
    // From the venue's own roll-up: the period's 4 never stands in for it.
    expect(value('venue-events-conducted')).toHaveTextContent('0');
    expect(value('venue-events-upcoming')).toHaveTextContent('3');
    expect(value('venue-events-live')).toHaveTextContent('1');
    expect(screen.getByText('Events completed at your venue')).toBeTruthy();
    expect(value('venue-requests')).toHaveTextContent('2');
    expect(value('venue-booked')).toHaveTextContent('6');
    expect(value('venue-booked-amount')).toHaveTextContent('₹4,500');
    expect(screen.getByText('Booking requests waiting for your reply')).toBeTruthy();
    expect(screen.getByTestId('upcoming-bookings')).toHaveTextContent('v1');
    expect(screen.queryByTestId('venue-not-live')).toBeNull();
  });

  it('says a venue is not live until Duncit approves it', () => {
    renderWithProviders(
      <VenueHighlights
        {...props({ venue: { ...VENUE, status: VenueStatus.Submitted } as DashboardVenue })}
      />,
    );
    expect(screen.getByTestId('venue-not-live')).toHaveTextContent(/not live yet/);
  });

  it('holds each figure as a dash until it arrives', () => {
    mockVenueEvents = null;
    renderWithProviders(<VenueHighlights {...props({ venue: VENUE, earnings: null })} />);
    for (const id of ['conducted', 'upcoming', 'live']) {
      expect(value(`venue-events-${id}`)).toHaveTextContent('–');
    }
    expect(value('venue-booked-amount')).toHaveTextContent('–');
    expect(value('venue-requests')).toHaveTextContent('2');
  });

  it('shows nothing before a venue is picked', () => {
    renderWithProviders(<VenueHighlights {...props()} />);
    expect(mockVenueStatsFor).toHaveBeenCalledWith(null);
    expect(screen.queryByTestId('studio-highlights')).toBeNull();
  });
});

describe('HostHighlights', () => {
  it('shows pods in the period, pods ahead, the payout waiting and the wallet', () => {
    renderWithProviders(<HostHighlights {...props()} />);
    expect(value('host-pods')).toHaveTextContent('4');
    expect(value('host-upcoming')).toHaveTextContent('3');
    expect(value('host-pending')).toHaveTextContent('₹800');
    expect(value('host-wallet')).toHaveTextContent('₹1,250');
    expect(screen.getByText('What you can withdraw now')).toBeTruthy();
  });

  it('holds each figure as a dash until it arrives', () => {
    mockHost = { ...mockHost, wallet: null, earnings: null };
    renderWithProviders(<HostHighlights {...props({ earnings: null })} />);
    expect(value('host-pods')).toHaveTextContent('–');
    expect(value('host-pending')).toHaveTextContent('–');
    expect(value('host-wallet')).toHaveTextContent('–');
  });
});

describe('ClubHighlights', () => {
  it('reads the admin’s clubs over the dashboard period, fill as a whole percent', () => {
    renderWithProviders(<ClubHighlights {...props()} />);
    expect(mockKpisFor).toHaveBeenCalledWith(WINDOW);
    expect(value('club-pods')).toHaveTextContent('14');
    expect(value('club-bookings')).toHaveTextContent('120');
    expect(value('club-fill')).toHaveTextContent('76%');
    expect(value('club-followers')).toHaveTextContent('9');
  });

  it('holds the figures as a dash until they arrive', () => {
    mockKpis = null;
    renderWithProviders(<ClubHighlights {...props()} />);
    for (const id of ['club-pods', 'club-bookings', 'club-fill', 'club-followers']) {
      expect(value(id)).toHaveTextContent('–');
    }
  });
});

describe('BrandHighlights', () => {
  const brand: StudioEarnings = {
    currency: '₹',
    total: 900,
    bars: [],
    orders: 7,
    items: 11,
    gross: 1000,
  };

  it('shows orders, items and sales for the period, and the products in stock now', () => {
    renderWithProviders(<BrandHighlights {...props({ earnings: brand })} />);
    expect(mockEcommDashboard).toHaveBeenCalledWith(true);
    expect(value('brand-orders')).toHaveTextContent('7');
    expect(value('brand-items')).toHaveTextContent('11');
    expect(value('brand-gross')).toHaveTextContent('₹1,000');
    expect(value('brand-stock')).toHaveTextContent('2/3');
  });

  it('reads missing sales as nothing, and dashes until the earnings arrive', () => {
    renderWithProviders(
      <BrandHighlights {...props({ earnings: { ...brand, gross: undefined } })} />,
    );
    expect(value('brand-gross')).toHaveTextContent('₹0');
    screen.unmount();
    renderWithProviders(<BrandHighlights {...props({ earnings: null })} />);
    expect(value('brand-orders')).toHaveTextContent('–');
    expect(value('brand-gross')).toHaveTextContent('–');
  });

  it('asks for nothing and shows nothing while products are off in Admin', () => {
    mockProductsVisible = false;
    renderWithProviders(<BrandHighlights {...props({ earnings: brand })} />);
    expect(mockEcommDashboard).toHaveBeenCalledWith(false);
    expect(screen.queryByTestId('studio-highlights')).toBeNull();
  });
});
