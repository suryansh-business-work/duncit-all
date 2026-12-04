import { fireEvent, screen } from '@testing-library/react-native';
import type { FoodOwnerVenue } from '@duncit/utils';

import { useFoodDeskVenues } from '@/hooks/useFoodDesk';
import {
  VenueFoodCouponsScreen,
  VenueFoodDashboardScreen,
  VenueFoodMenuScreen,
  VenueFoodOrdersScreen,
  VenueFoodSettingsScreen,
} from '@/screens/VenueFoodDeskScreens';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('@/hooks/useFoodDesk', () => ({ useFoodDeskVenues: jest.fn() }));
jest.mock('@/components/StackScreen', () => ({
  StackScreen: ({
    title,
    testID,
    children,
  }: {
    title: string;
    testID: string;
    children: unknown;
  }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text, View } = require('react-native');
    return (
      <View testID={testID}>
        <Text testID="screen-title">{title}</Text>
        {children}
      </View>
    );
  },
}));
jest.mock('@/components/PullToRefresh', () => ({
  RefreshScrollView: ({ children }: { children: unknown }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { View } = require('react-native');
    return <View>{children}</View>;
  },
}));
jest.mock('@/components/studio-options/SelectedVenueBar', () => ({ SelectedVenueBar: () => null }));
// Each tool has its own suite; here each only has to show which venue, and which half, it was handed.
type BodyProps = { venueId: string; part?: string };
// Read when a stub renders, not when jest hoists the factories above this line.
const mockBody = (name: string, { venueId, part }: BodyProps) => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text } = require('react-native');
  return <Text testID={`${name}-stub`}>{[venueId, part].filter(Boolean).join(':')}</Text>;
};
jest.mock('@/components/venue-food-desk/menu/VenueFoodMenuBody', () => ({
  VenueFoodMenuBody: (p: BodyProps) => mockBody('menu-body', p),
}));
jest.mock('@/components/venue-food-desk/VenueFoodDashboardBody', () => ({
  VenueFoodDashboardBody: (p: BodyProps) => mockBody('dashboard-body', p),
}));
jest.mock('@/components/venue-food-desk/VenueFoodOrdersBody', () => ({
  VenueFoodOrdersBody: (p: BodyProps) => mockBody('orders-body', p),
}));
jest.mock('@/components/venue-food-desk/VenueKitchenScreensCard', () => ({
  VenueKitchenScreensCard: (p: BodyProps) => mockBody('kitchen-card', p),
}));
jest.mock('@/components/venue-food-desk/VenueFoodCouponsBody', () => ({
  VenueFoodCouponsBody: (p: BodyProps) => mockBody('coupons-body', p),
}));

const pick = (offersFood: boolean) => {
  const venue: FoodOwnerVenue = { id: 'v1', venue_name: 'Sunset Cafe', offers_food: offersFood };
  jest.mocked(useFoodDeskVenues).mockReturnValue({
    venues: [venue],
    venue,
    venueId: venue.id,
    selectVenue: jest.fn(),
    isLoading: false,
    error: null,
  });
};

beforeEach(() => jest.clearAllMocks());

describe('the food desk screens', () => {
  it('opens Food Settings for a venue that serves no food, on its settings half', () => {
    pick(false);
    renderWithProviders(<VenueFoodSettingsScreen />);

    expect(screen.getByTestId('screen-title')).toHaveTextContent('Food Settings');
    expect(screen.getByTestId('menu-body-stub')).toHaveTextContent('v1:settings');
    expect(screen.queryByTestId('venue-food-settings-screen-no-food')).toBeNull();
  });

  it('opens the Food Menu for every venue, on its menu half', () => {
    pick(false);
    renderWithProviders(<VenueFoodMenuScreen />);

    expect(screen.getByTestId('screen-title')).toHaveTextContent('Food Menu');
    expect(screen.getByTestId('menu-body-stub')).toHaveTextContent('v1:menu');
  });

  it.each([
    ['dashboard', VenueFoodDashboardScreen, 'venue-food-dashboard-screen'],
    ['orders', VenueFoodOrdersScreen, 'venue-food-orders-screen'],
    ['coupons', VenueFoodCouponsScreen, 'venue-food-coupons-screen'],
  ])(
    'stops the %s of a venue that serves no food and opens Food Settings',
    (name, Screen, testID) => {
      pick(false);
      renderWithProviders(<Screen />);

      expect(screen.getByTestId(`${testID}-no-food`)).toBeOnTheScreen();
      expect(screen.queryByTestId(`${name}-body-stub`)).toBeNull();
      const open = screen.getByTestId(`${testID}-open-settings`);
      expect(open).toHaveTextContent('Open Food Settings');
      fireEvent.press(open);
      expect(mockNavigate).toHaveBeenCalledWith('VenueFoodSettings');
    },
  );

  it('opens the orders board and the kitchen screens of a venue that serves food', () => {
    pick(true);
    renderWithProviders(<VenueFoodOrdersScreen />);

    expect(screen.queryByTestId('venue-food-orders-screen-no-food')).toBeNull();
    expect(screen.getByTestId('orders-body-stub')).toHaveTextContent('v1');
    expect(screen.getByTestId('kitchen-card-stub')).toHaveTextContent('v1');
  });
});
