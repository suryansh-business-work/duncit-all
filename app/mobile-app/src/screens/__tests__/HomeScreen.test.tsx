import { act, screen } from '@testing-library/react-native';

import { HomeScreen } from '@/screens/HomeScreen';
import { useLiveBarStore } from '@/stores/live-bar.store';
import { renderWithProviders } from '@/utils/test-utils';

let mockComingSoon = false;
jest.mock('@/hooks/useComingSoonCity', () => ({ useComingSoonCity: () => mockComingSoon }));
jest.mock('@/hooks/useLocations', () => ({ useLocations: () => ({ selectedId: 'loc-1' }) }));
jest.mock('@/components/city-launch', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    CityLaunchView: ({ bottomSpace }: { bottomSpace: number }) => (
      <Text testID="city-launch">{bottomSpace}</Text>
    ),
  };
});
// The live bar has its own tests; here only where Home puts it.
jest.mock('@/components/live-roles', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    LiveRolesDock: ({ navShown }: { navShown: boolean }) => (
      <Text testID="live-dock">{navShown ? 'above-menu' : 'screen-edge'}</Text>
    ),
  };
});
// The header pulls in branding/account data; it's unit-tested on its own.
jest.mock('@/components/AppHeader', () => ({ AppHeader: () => null }));
// The status rail has its own data graph + unit tests; stub it in this shell test.
jest.mock('@/components/status/StatusRail', () => ({ StatusRail: () => null }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: jest.fn() }),
  useRoute: () => ({ name: 'HomeTab' }),
}));

// Stub the data hooks so the screen renders deterministically (no network).
jest.mock('@/hooks/useMe', () => ({ useMe: () => ({ data: undefined }) }));
jest.mock('@/hooks/useActiveAds', () => ({
  useActiveAds: () => ({ ads: [], loading: false }),
}));
jest.mock('@/hooks/useHomeFeed', () => ({
  useHomeFeed: () => ({
    isLoading: false,
    hasData: true,
    categoryChips: [],
    vibeCategories: [],
    hasContent: false,
    clubsWithPods: [],
    featuredPods: [],
    ongoingPods: [],
    previousPods: [],
    activePods: [],
    totalPods: 0,
    refetch: jest.fn(),
  }),
}));

describe('HomeScreen', () => {
  beforeEach(() => {
    mockComingSoon = false;
    useLiveBarStore.setState({ height: 0 });
  });

  it('keeps the live bar above the menu on the feed', () => {
    renderWithProviders(<HomeScreen />);
    expect(screen.getByTestId('live-dock')).toHaveTextContent('above-menu');
  });

  it('puts the live bar on the screen edge over the waitlist, clear of its foot', () => {
    mockComingSoon = true;
    renderWithProviders(<HomeScreen />);
    expect(screen.getByTestId('live-dock')).toHaveTextContent('screen-edge');
    expect(screen.getByTestId('city-launch')).toHaveTextContent('34');
    act(() => useLiveBarStore.getState().setHeight(80));
    expect(screen.getByTestId('city-launch')).toHaveTextContent('114');
  });

  it('renders the home feed shell', () => {
    renderWithProviders(<HomeScreen />);
    expect(screen.getByTestId('home-screen')).toBeOnTheScreen();
    expect(screen.getByTestId('home-feed')).toBeOnTheScreen();
    expect(screen.getByTestId('home-empty')).toBeOnTheScreen();
  });
});
