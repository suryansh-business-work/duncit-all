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
const mockEarningsFor = jest.fn();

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
jest.mock('@/hooks/useStudioEmailGate', () => {
  const { Text: RNText } = jest.requireActual('react-native');
  return {
    useStudioEmailGate: () => ({ guard: mockGuard, dialog: <RNText testID="email-gate-dialog" /> }),
  };
});
jest.mock('@studio/dashboard/earnings/useStudioEarnings', () => ({
  useStudioEarnings: (studio: string, window: unknown, venueId: string | null) => {
    mockEarningsFor(studio, window, venueId);
    return { earnings: null, failed: false, retry: jest.fn() };
  },
}));
jest.mock('@studio/dashboard/highlights', () => {
  const { Text: RNText } = jest.requireActual('react-native');
  const block = (studio: string) =>
    function Highlights({ venue }: { venue: { id: string } | null }) {
      return <RNText testID={`highlights-${studio}`}>{venue?.id ?? 'none'}</RNText>;
    };
  return {
    HIGHLIGHTS: {
      venue: block('venue'),
      host: block('host'),
      club: block('club'),
      brand: block('brand'),
    },
  };
});
jest.mock('@/components/venue-setup/progress/VenueSetupCard', () => {
  const { Text: RNText } = jest.requireActual('react-native');
  return {
    VenueSetupCard: ({ venueId }: { venueId: string }) => (
      <RNText testID="venue-setup-card">{venueId}</RNText>
    ),
  };
});
jest.mock('@/venueSmart/home/VenueSmartHome', () => {
  const { Text: RNText } = jest.requireActual('react-native');
  return {
    VenueSmartHome: ({ venueId }: { venueId: string | null }) => (
      <RNText testID="venue-smart-home">{venueId ?? 'none'}</RNText>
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

it('leads with the picked venue’s setup checklist, and shows none without a venue', () => {
  const { unmount } = renderWithProviders(<DashboardScreen />);
  expect(screen.getByTestId('venue-setup-card')).toHaveTextContent('v1');
  unmount();
  mockVenue = null;
  renderWithProviders(<DashboardScreen />);
  expect(screen.queryByTestId('venue-setup-card')).toBeNull();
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

it('says in one line what the dashboard shows', () => {
  renderWithProviders(<DashboardScreen />);
  expect(screen.getByTestId('studio-dashboard-lead')).toHaveTextContent(
    'Your earnings and key numbers for the dates you pick.',
  );
});

it('reads the picked venue’s earnings and figures for today', () => {
  renderWithProviders(<DashboardScreen />);
  const [studio, window, venueId] = mockEarningsFor.mock.calls[0];
  expect([studio, venueId]).toEqual(['venue', 'v1']);
  expect(screen.getByTestId('dashboard-period-TODAY').props['aria-checked']).toBe(true);
  expect(Date.parse(window.to) - Date.parse(window.from)).toBeLessThan(86_400_000);
  expect(screen.getByTestId('highlights-venue')).toHaveTextContent('v1');
  expect(screen.getByTestId('studio-earnings')).toBeTruthy();
  // Venue Smart leads the home, for the same picked venue.
  expect(screen.getByTestId('venue-smart-home')).toHaveTextContent('v1');
});

it('waits with no venue before one exists', () => {
  mockVenue = null;
  renderWithProviders(<DashboardScreen />);
  expect(mockEarningsFor).toHaveBeenCalledWith('venue', expect.anything(), null);
  expect(screen.getByTestId('highlights-venue')).toHaveTextContent('none');
  expect(screen.getByTestId('venue-smart-home')).toHaveTextContent('none');
});

it('re-reads the dashboard when another period is picked', () => {
  renderWithProviders(<DashboardScreen />);
  const before = mockEarningsFor.mock.calls.at(-1)?.[1];
  fireEvent.press(screen.getByTestId('dashboard-period-LAST_3_MONTHS'));
  const after = mockEarningsFor.mock.calls.at(-1)?.[1];
  expect(after).not.toEqual(before);
  expect(Date.parse(after.to) - Date.parse(after.from)).toBeGreaterThan(80 * 86_400_000);
});

it.each(['host', 'club', 'brand'] as const)('%s: reads its own earnings, with no venue', (id) => {
  mockStudio = STUDIO_VARIANTS[id];
  renderWithProviders(<DashboardScreen />);
  expect(mockEarningsFor).toHaveBeenCalledWith(id, expect.anything(), null);
  expect(screen.getByTestId(`highlights-${id}`)).toHaveTextContent('none');
  expect(screen.queryByTestId('venue-smart-home')).toBeNull();
});

it('shows the waiting card only while something waits', () => {
  mockCounts = {};
  renderWithProviders(<DashboardScreen />);
  expect(screen.queryByText('Needs your attention')).toBeNull();
});

it('opens the full dashboard from More details', () => {
  renderWithProviders(<DashboardScreen />);
  expect(screen.getByText('More details')).toBeTruthy();
  fireEvent.press(screen.getByTestId('studio-dashboard-full-open'));
  expect(mockNavigate).toHaveBeenCalledWith('VenueManage');
});

it('leaves the details row out for a studio without a full dashboard', () => {
  mockStudio = { ...STUDIO_VARIANTS.venue, fullDashboard: null };
  renderWithProviders(<DashboardScreen />);
  expect(screen.queryByTestId('studio-dashboard-full')).toBeNull();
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

  it('has no studio blocks: no lead line, no earnings, no figures', () => {
    renderWithProviders(<DashboardScreen />);
    expect(screen.queryByTestId('studio-dashboard-lead')).toBeNull();
    expect(screen.queryByTestId('studio-earnings')).toBeNull();
    expect(mockEarningsFor).not.toHaveBeenCalled();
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
