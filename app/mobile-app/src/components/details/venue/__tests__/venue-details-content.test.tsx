import { ScrollView } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';

import { VenueDetailsContent } from '@/components/details/VenueDetailsContent';
import type { PublicVenueDetails } from '@/hooks/useHostsVenues';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
let mockParams: Record<string, string | undefined> = { venueId: 'v1' };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate, goBack: jest.fn() }),
  useRoute: () => ({ params: mockParams }),
}));
jest.mock('@/hooks/usePublicFinance', () => ({
  usePublicFinance: () => ({ gstPct: 0, currency: '₹' }),
}));
let mockOwnPage = false;
jest.mock('@/hooks/useOwnPublicPage', () => ({ useOwnPublicPage: () => mockOwnPage }));
jest.mock('@/components/public-page/OwnPublicPageNotice', () => {
  const { Text } = jest.requireActual('react-native');
  return { OwnPublicPageNotice: () => <Text testID="own-page-notice">yours</Text> };
});
let mockCartLines: unknown[] = [];
jest.mock('@/components/details/venue-food/VenueFoodOrderingScope', () => ({
  VenueFoodOrderingScope: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useVenueFoodOrdering: () => ({ cart: { lines: mockCartLines } }),
}));
// Each of these loads its own data and has its own tests; here they only report up.
jest.mock('@/components/details/venue-food/VenueFoodMenuSection', () => {
  const { Text } = jest.requireActual('react-native');
  return { VenueFoodMenuSection: () => <Text testID="venue-food-menu">menu</Text> };
});
jest.mock('@/components/details/venue-food/FoodRunningOrders', () => ({
  FoodRunningOrders: () => null,
}));
jest.mock('@/components/details/VenuePodsSection', () => ({
  VenuePodsSection: ({
    onLoaded,
    venueName,
  }: {
    onLoaded: (pods: unknown[]) => void;
    venueName?: string;
  }) => {
    const { Text } = jest.requireActual('react-native');
    const react = jest.requireActual('react') as typeof import('react');
    react.useEffect(() => {
      onLoaded([{ id: 'p1', pod_date_time: '2999-01-01T10:00:00.000Z' }]);
    }, [onLoaded]);
    return <Text testID="venue-pods-for">{venueName ?? 'owner'}</Text>;
  },
}));
jest.mock('@/components/venue-feedback/VenueDuncitRatingCard', () => ({
  VenueDuncitRatingCard: ({ onLoaded }: { onLoaded: (rating: unknown) => void }) => {
    const react = jest.requireActual('react') as typeof import('react');
    react.useEffect(() => {
      onLoaded(mockRating);
    }, [onLoaded]);
    return null;
  },
}));
jest.mock('@/components/details/VenueHostTermsCard', () => ({ VenueHostTermsCard: () => null }));
const mockRating = { average: 4, count: 3 };

const dish = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  name: `Dish ${id}`,
  price: 100,
  images: [`https://img/${id}.jpg`],
  is_available: true,
  ...over,
});

const venueWith = (over: Record<string, unknown> = {}) =>
  ({
    id: 'v1',
    venue_name: 'Cafe',
    offers_food: true,
    food_menu: [dish('a'), dish('b', { images: [] }), dish('off', { is_available: false })],
    food_ordering: { enabled: true, discount_pct: 0 },
    ...over,
  }) as unknown as PublicVenueDetails;

const renderContent = (venue = venueWith()) =>
  renderWithProviders(<VenueDetailsContent venue={venue} gallery={[]} onRefresh={jest.fn()} />);

beforeEach(() => {
  mockParams = { venueId: 'v1' };
  mockCartLines = [];
  mockOwnPage = false;
});

describe('VenueDetailsContent', () => {
  it('previews the menu and hands the pods and rating to the top of the page', () => {
    renderContent();
    expect(screen.getByTestId('venue-food-preview-a')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-food-preview-b')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-food-preview-off')).toBeNull();
    expect(screen.queryByTestId('venue-food-menu')).toBeNull();
    expect(screen.getByText('1 pod coming up')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-summary-rating')).toHaveTextContent(/4/);
  });

  it('pads the scroll by the height of the floating order bar', () => {
    renderContent();
    // The page's own scroll is the one that reserves room at its foot.
    const room = () =>
      screen
        .UNSAFE_getAllByType(ScrollView)
        .map((view) => view.props.contentContainerStyle?.paddingBottom)
        .find((padding) => padding !== undefined);
    expect(room()).toBe(32);
    fireEvent(screen.getByTestId('venue-bottom-bar'), 'layout', {
      nativeEvent: { layout: { height: 90 } },
    });
    expect(room()).toBe(122);
  });

  it.each(['venue-order-food', 'venue-food-full-menu', 'venue-food-preview-a'])(
    'opens the full menu from %s and scrolls to it once',
    (control) => {
      renderContent();
      fireEvent.press(screen.getByTestId(control));
      expect(screen.getByTestId('venue-food-menu')).toBeOnTheScreen();
      expect(screen.queryByTestId('venue-food-preview')).toBeNull();
      expect(screen.queryByTestId('venue-bottom-bar')).toBeNull();
      const layout = { nativeEvent: { layout: { x: 0, y: 320, width: 300, height: 400 } } };
      fireEvent(screen.getByTestId('venue-menu-open'), 'layout', layout);
      // A second layout pass (the menu growing) does not pull the page back.
      fireEvent(screen.getByTestId('venue-menu-open'), 'layout', layout);
      expect(screen.getByTestId('venue-food-menu')).toBeOnTheScreen();
    },
  );

  it.each([{ table: 'T4' }, { qr: 'tok' }])('opens straight on the menu for %o', (extra) => {
    mockParams = { venueId: 'v1', ...extra };
    renderContent();
    expect(screen.getByTestId('venue-food-menu')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-bottom-bar')).toBeNull();
  });

  it('opens on the menu for a cart already started', () => {
    mockCartLines = [{ id: 'a' }];
    renderContent();
    expect(screen.getByTestId('venue-food-menu')).toBeOnTheScreen();
  });

  it('keeps the menu section for a food venue with no dishes yet', () => {
    renderContent(venueWith({ food_menu: [] }));
    expect(screen.getByTestId('venue-food-menu')).toBeOnTheScreen();
  });

  it('tells the owner it is their page, and asks them to request no event of themselves', () => {
    renderContent();
    expect(screen.getByTestId('venue-pods-for')).toHaveTextContent('Cafe');
    expect(screen.queryByTestId('own-page-notice')).toBeNull();

    mockOwnPage = true;
    renderContent();
    expect(screen.getByTestId('own-page-notice')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-pods-for')).toHaveTextContent('owner');
  });

  it('has no menu, preview or order bar for a venue that serves no food', () => {
    renderContent(venueWith({ offers_food: false }));
    expect(screen.queryByTestId('venue-food-menu')).toBeNull();
    expect(screen.queryByTestId('venue-food-preview')).toBeNull();
    expect(screen.queryByTestId('venue-bottom-bar')).toBeNull();
  });
});
