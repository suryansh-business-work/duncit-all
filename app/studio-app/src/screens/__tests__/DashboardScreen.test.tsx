import type { ReactNode } from 'react';
import { Linking } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import { STUDIO_OPTION_LIST, type StudioOptionItem } from '@duncit/utils';

import { renderWithProviders } from '@/utils/test-utils';
import { STUDIO_VARIANTS, type StudioVariant } from '@studio/variant/studioVariants';
import { DashboardScreen } from '../DashboardScreen';

const mockNavigate = jest.fn();
const mockDispatch = jest.fn();
let mockStudio: StudioVariant;
const mockMenuOpen = jest.fn();
const mockGuard = jest.fn((_mode: string, open: () => void) => open());
let mockFirstName: string | undefined;
let mockVenue: { id: string; capacity?: number | null; status?: string | null } | null;
let mockCounts: Record<string, number>;

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, dispatch: mockDispatch }),
}));
jest.mock('@studio/variant/currentStudio', () => ({ currentStudio: () => mockStudio }));
jest.mock('@studio/components/StudioTabScreen', () => ({
  StudioTabScreen: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('@/hooks/useMe', () => ({
  useMe: () => ({ data: { me: { first_name: mockFirstName } } }),
}));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({
    venues: mockVenue ? [mockVenue, { id: 'v2' }] : [],
    venue: mockVenue,
    venueId: mockVenue?.id ?? null,
  }),
}));
jest.mock('@/hooks/useVenueOwnerStats', () => ({
  useVenueOwnerStats: (id: string | null) => ({ stats: { id } }),
}));
jest.mock('@/hooks/useStudioEmailGate', () => {
  const { Text: RNText } = jest.requireActual('react-native');
  return {
    useStudioEmailGate: () => ({ guard: mockGuard, dialog: <RNText testID="email-gate-dialog" /> }),
  };
});
jest.mock('@/components/studio', () => {
  const { Text: RNText } = jest.requireActual('react-native');
  return {
    StatTile: ({ label, value }: { label: string; value: string | number }) => (
      <RNText testID={`stat-${label}`}>{String(value)}</RNText>
    ),
    VenueSlotEarningsTiles: ({ stats }: { stats: { id: string } }) => (
      <RNText testID="slot-earnings">{stats.id}</RNText>
    ),
  };
});
jest.mock('@/components/venue-pricing/UpcomingBookingsCard', () => {
  const { Text: RNText } = jest.requireActual('react-native');
  return {
    UpcomingBookingsCard: ({ venueId }: { venueId: string }) => (
      <RNText testID="upcoming">{venueId}</RNText>
    ),
  };
});
jest.mock('@studio/studio/useStudioAppMenu', () => ({
  ...jest.requireActual('@studio/studio/useStudioAppMenu'),
  useStudioAppMenu: () => {
    const { STUDIO_OPTION_LIST: list } = jest.requireActual('@duncit/utils');
    return {
      items: list.VENUE,
      open: mockMenuOpen,
      countFor: (item: StudioOptionItem) => mockCounts[item.key] ?? 0,
    };
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockStudio = STUDIO_VARIANTS.venue;
  mockFirstName = 'Asha';
  mockVenue = { id: 'v1', capacity: 40, status: 'APPROVED' };
  mockCounts = { 'slot-requests': 2 };
});

it('greets the owner by first name, or plainly without one', () => {
  const { unmount } = renderWithProviders(<DashboardScreen />);
  expect(screen.getByTestId('studio-dashboard-greeting')).toHaveTextContent('Hello, Asha');
  unmount();
  mockFirstName = '  ';
  renderWithProviders(<DashboardScreen />);
  expect(screen.getByTestId('studio-dashboard-greeting')).toHaveTextContent('Hello');
});

it('lists only the options with something waiting', () => {
  renderWithProviders(<DashboardScreen />);
  expect(screen.getByTestId('attention-slot-requests')).toBeTruthy();
  expect(screen.queryByTestId('attention-pods')).toBeNull();
});

it('opens an option through the verified-email gate', () => {
  renderWithProviders(<DashboardScreen />);
  fireEvent.press(screen.getByTestId('quick-action-food-orders'));
  const item = STUDIO_OPTION_LIST.VENUE.find((o) => o.key === 'food-orders');
  expect(mockGuard).toHaveBeenCalledWith('VENUE', expect.any(Function));
  expect(mockMenuOpen).toHaveBeenCalledWith({ mode: 'VENUE', item });
  expect(screen.getByTestId('email-gate-dialog')).toBeTruthy();
});

it('shows the picked venue figures, earnings and bookings', () => {
  renderWithProviders(<DashboardScreen />);
  expect(screen.getByTestId('stat-Listed')).toHaveTextContent('2');
  expect(screen.getByTestId('slot-earnings')).toHaveTextContent('v1');
  expect(screen.getByTestId('upcoming')).toHaveTextContent('v1');
  expect(screen.getAllByText('40')).toHaveLength(1);
  expect(screen.getAllByText('APPROVED')).toHaveLength(1);
});

it('shows dashes and no venue cards before a venue exists', () => {
  mockVenue = null;
  renderWithProviders(<DashboardScreen />);
  expect(screen.getAllByText('-')).toHaveLength(2);
  expect(screen.queryByTestId('slot-earnings')).toBeNull();
  expect(screen.queryByTestId('upcoming')).toBeNull();
});

it('shows a dash for a venue with no capacity set', () => {
  mockVenue = { id: 'v1', capacity: 0, status: null };
  renderWithProviders(<DashboardScreen />);
  expect(screen.getAllByText('-')).toHaveLength(2);
});

it('opens the full dashboard and the Studio tab', () => {
  renderWithProviders(<DashboardScreen />);
  fireEvent.press(screen.getByTestId('studio-dashboard-full-open'));
  expect(mockNavigate).toHaveBeenCalledWith('VenueManage');
  fireEvent.press(screen.getByTestId('studio-dashboard-options-open'));
  expect(mockNavigate).toHaveBeenCalledWith('StudioTab');
});

it('leaves the full-dashboard row out for a studio without one', () => {
  mockStudio = { ...STUDIO_VARIANTS.venue, fullDashboard: null };
  renderWithProviders(<DashboardScreen />);
  expect(screen.queryByTestId('studio-dashboard-full')).toBeNull();
  expect(screen.getByTestId('studio-dashboard-options')).toBeTruthy();
});

describe('Gig Jobs', () => {
  beforeEach(() => {
    mockStudio = STUDIO_VARIANTS.gig;
  });

  it('greets, says what the app is for and shows its three ways in', () => {
    renderWithProviders(<DashboardScreen />);
    expect(screen.getByTestId('studio-dashboard-greeting')).toHaveTextContent('Hello, Asha');
    expect(screen.getByTestId('gig-dashboard-lead')).toBeTruthy();
    expect(screen.getByTestId('quick-action-gigs-browse')).toBeTruthy();
    expect(screen.getByTestId('quick-action-gigs-post')).toBeTruthy();
    expect(screen.getByTestId('quick-action-gigs-mine')).toBeTruthy();
  });

  it('has no studio blocks: nothing waiting, no figures, no options tab', () => {
    renderWithProviders(<DashboardScreen />);
    expect(screen.queryByTestId('studio-highlights')).toBeNull();
    expect(screen.queryByTestId('studio-dashboard-options')).toBeNull();
    expect(mockGuard).not.toHaveBeenCalled();
  });

  it('pushes the member Gig Jobs screen, so Back comes home', () => {
    const openURL = jest.spyOn(Linking, 'openURL');
    renderWithProviders(<DashboardScreen />);
    fireEvent.press(screen.getByTestId('quick-action-gigs-post'));
    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'PUSH', payload: { name: 'GigJobForm', params: undefined } }),
    );
    expect(openURL).not.toHaveBeenCalled();
  });
});
