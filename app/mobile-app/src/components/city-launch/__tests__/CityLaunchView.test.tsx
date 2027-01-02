import { fireEvent, screen } from '@testing-library/react-native';

import { CityLaunchView } from '@/components/city-launch/CityLaunchView';
import { useCityLaunch } from '@/hooks/useCityLaunch';
import { CityLaunchScreen } from '@/screens/CityLaunchScreen';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useCityLaunch', () => ({ useCityLaunch: jest.fn() }));
jest.mock('@/hooks/useLogout', () => ({ useLogout: () => jest.fn() }));
jest.mock('@/hooks/useLocations', () => ({
  useLocations: () => ({
    locations: [{ id: 'loc1', location_id: 'agra', location_name: 'Agra' }],
  }),
}));
jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: { locationId: 'agra' } }),
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn(), navigate: jest.fn() }),
}));
jest.mock('@/components/city-launch/CityLaunchHero', () => {
  const { View } = jest.requireActual('react-native');
  return {
    CityLaunchHero: ({ cta }: { cta: React.ReactNode }) => (
      <View testID="city-launch-hero">{cta}</View>
    ),
  };
});
jest.mock('@/components/city-launch/CityLaunchRoleSection', () => ({
  CityLaunchRoleSection: () => null,
}));
jest.mock('@/components/city-launch/CityLaunchAdded', () => {
  const { View } = jest.requireActual('react-native');
  return { CityLaunchAdded: () => <View testID="city-launch-added" /> };
});
jest.mock('@/components/city-launch/CityLaunchNotify', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    CityLaunchNotify: ({ onSubscribe }: { onSubscribe: (shared: boolean) => void }) => (
      <Text testID="city-launch-notify" onPress={() => onSubscribe(true)}>
        join
      </Text>
    ),
  };
});

const subscribe = jest.fn();

const launch = (over: { subscribed?: boolean; problem?: 'WHATSAPP_REQUIRED' } = {}) =>
  (useCityLaunch as jest.Mock).mockReturnValue({
    status: {
      is_subscribed: over.subscribed ?? false,
      launch_media: {},
      location: { location_id: 'agra', location_name: 'Agra', whatsapp_group_url: '' },
    },
    isLoading: false,
    loadError: null,
    subscribing: false,
    problem: over.problem ?? null,
    subscribe,
  });

const inBar = () => screen.getByTestId('city-launch-join-bar');

beforeEach(() => subscribe.mockReset());

describe('the join button on the standalone city page', () => {
  it('floats under the scroll, which keeps room for it, and still adds the name', () => {
    launch();
    renderWithProviders(<CityLaunchScreen />);
    expect(screen.getByTestId('city-launch-hero')).not.toContainElement(
      screen.getByTestId('city-launch-notify'),
    );
    fireEvent(inBar(), 'layout', { nativeEvent: { layout: { height: 96 } } });
    expect(screen.getByTestId('city-launch-view')).toHaveStyle({ paddingBottom: 96 });
    fireEvent.press(screen.getByTestId('city-launch-notify'));
    expect(subscribe).toHaveBeenCalledWith(true);
  });

  it('goes back into the hero when a WhatsApp number is needed', () => {
    launch({ problem: 'WHATSAPP_REQUIRED' });
    renderWithProviders(<CityLaunchView locationId="agra" bottomSpace={40} pinCta />);
    expect(screen.queryByTestId('city-launch-join-bar')).toBeNull();
    expect(screen.getByTestId('city-launch-hero')).toContainElement(
      screen.getByTestId('city-launch-notify'),
    );
  });

  it('is gone once the name is added', () => {
    launch({ subscribed: true });
    renderWithProviders(<CityLaunchView locationId="agra" bottomSpace={40} pinCta />);
    expect(screen.queryByTestId('city-launch-join-bar')).toBeNull();
    expect(screen.getByTestId('city-launch-added')).toBeOnTheScreen();
  });

  it('stays in the hero on Home, which has the floating menu', () => {
    launch();
    renderWithProviders(<CityLaunchView locationId="agra" bottomSpace={80} />);
    expect(screen.queryByTestId('city-launch-join-bar')).toBeNull();
    fireEvent.press(screen.getByTestId('city-launch-notify'));
    expect(subscribe).toHaveBeenCalledWith(true);
    expect(screen.getByTestId('city-launch-view')).toHaveStyle({ paddingBottom: 80 });
  });
});
