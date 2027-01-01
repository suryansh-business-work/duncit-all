import { screen } from '@testing-library/react-native';

import { useMe } from '@/hooks/useMe';
import { useVenuesWithSettings } from '@/hooks/useVenuesWithSettings';
import {
  HostBannerKitScreen,
  HostBannersScreen,
  VenueBannerKitScreen,
  VenueBannersScreen,
} from '@/screens/BannerKitScreens';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/components/AppHeader', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return { AppHeader: () => <V testID="app-header-stub" /> };
});
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn() }),
}));
jest.mock('@/hooks/useMe', () => ({ useMe: jest.fn() }));
jest.mock('@/hooks/useVenuesWithSettings', () => ({ useVenuesWithSettings: jest.fn() }));
// The cards are tested on their own; here only what each screen hands them matters.
jest.mock('@/components/banner-kit/BannerKitCard', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: T } = require('react-native');
  return {
    BannerKitCard: ({ entity, venueId }: { entity: string; venueId?: string }) => (
      <T testID="kit-card">{`${entity}|${venueId ?? '-'}`}</T>
    ),
  };
});
jest.mock('@/components/banner-kit/PodBannersCard', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: T } = require('react-native');
  return {
    PodBannersCard: ({ filter }: { filter: { field: string; value: string } }) => (
      <T testID="pods-card">{`${filter.field}=${filter.value}`}</T>
    ),
  };
});
const mockedMe = useMe as jest.Mock;
const mockedVenues = useVenuesWithSettings as jest.Mock;

const venue = { id: 'v7', venue_name: 'The Loft', city: 'Pune', status: 'DRAFT' };

beforeEach(() => {
  mockedMe.mockReturnValue({ data: { me: { user_id: 'u9' } } });
  mockedVenues.mockReturnValue({
    venues: [venue],
    venue,
    venueId: venue.id,
    selectVenue: jest.fn(),
    isLoading: false,
    error: null,
    refetch: jest.fn(),
  });
});

describe('Banner Kit screens', () => {
  it("shows the host's own kit with the host hint", () => {
    renderWithProviders(<HostBannerKitScreen />);
    expect(screen.getByTestId('host-banner-kit-screen')).toBeTruthy();
    expect(screen.getByText('What your pod banners on Instagram are made from.')).toBeTruthy();
    expect(screen.getByTestId('kit-card')).toHaveTextContent('HOST|-');
  });

  it("shows the picked venue's kit, even a draft venue", () => {
    renderWithProviders(<VenueBannerKitScreen />);
    expect(screen.getByTestId('venue-banner-kit-screen')).toBeTruthy();
    expect(screen.getByTestId('kit-card')).toHaveTextContent('VENUE|v7');
  });
});

describe('Banners screens', () => {
  it("lists the host's pods by their account id", () => {
    renderWithProviders(<HostBannersScreen />);
    expect(screen.getByTestId('host-banners-screen')).toBeTruthy();
    expect(screen.getByTestId('pods-card')).toHaveTextContent('host_user_id=u9');
  });

  it('holds the host list empty until the account is in', () => {
    mockedMe.mockReturnValue({ data: undefined });
    renderWithProviders(<HostBannersScreen />);
    expect(screen.getByTestId('pods-card')).toHaveTextContent('host_user_id=');
  });

  it("lists the picked venue's pods", () => {
    renderWithProviders(<VenueBannersScreen />);
    expect(screen.getByTestId('venue-banners-screen')).toBeTruthy();
    expect(screen.getByTestId('pods-card')).toHaveTextContent('venue_id=v7');
  });

  it('shows no body while the venues load', () => {
    mockedVenues.mockReturnValue({
      venues: [],
      venue: null,
      venueId: '',
      selectVenue: jest.fn(),
      isLoading: true,
      error: null,
      refetch: jest.fn(),
    });
    renderWithProviders(<VenueBannersScreen />);
    expect(screen.getByTestId('venue-banners-screen-loading')).toBeTruthy();
    expect(screen.queryByTestId('pods-card')).toBeNull();
  });
});
