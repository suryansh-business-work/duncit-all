import { act, fireEvent, screen } from '@testing-library/react-native';
import * as Location from 'expo-location';

import { ClubMeetupVenuesSection } from '../ClubMeetupVenuesSection';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/constants/config', () => ({ config: { googleMapApiKey: 'KEY' } }));

// The global mock denies permission and returns a non-promise position; this
// section needs a granted-by-default flow it can override per test.
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  getCurrentPositionAsync: jest
    .fn()
    .mockResolvedValue({ coords: { latitude: 19.076, longitude: 72.8777 } }),
}));

const turf = {
  id: 'v1',
  venue_name: 'Turf Arena',
  venue_type: 'Turf',
  cover_image_url: 'https://img/turf.jpg',
  address_line1: 'Plot 4',
  address_line2: '',
  locality: 'Andheri',
  city: 'Mumbai',
  state: 'Maharashtra',
  country: 'India',
  postal_code: '400053',
  lat: 19.12,
  lng: 72.85,
};
const clubhouse = {
  id: 'v2',
  venue_name: 'Club House',
  venue_type: '',
  cover_image_url: '',
  address_line1: 'Lane 9',
  address_line2: 'Wing B',
  locality: 'Bandra',
  city: 'Mumbai',
  state: 'Maharashtra',
  country: 'India',
  postal_code: '400050',
  lat: null,
  lng: null,
};

const venues = [turf, clubhouse];

beforeEach(() => {
  jest.clearAllMocks();
  (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true });
  (Location.getCurrentPositionAsync as jest.Mock).mockResolvedValue({
    coords: { latitude: 19.076, longitude: 72.8777 },
  });
});

const locate = async () => {
  fireEvent.press(screen.getByTestId('club-venues-locate'));
  expect(screen.getByText('Locating…')).toBeOnTheScreen();
  await act(async () => {});
};

describe('ClubMeetupVenuesSection', () => {
  it('renders nothing without venues', () => {
    renderWithProviders(<ClubMeetupVenuesSection venues={[]} onOpenVenue={jest.fn()} />);
    expect(screen.queryByTestId('club-venues')).toBeNull();
  });

  it('lists each venue with its type and area, and shows the first one address + map', () => {
    renderWithProviders(<ClubMeetupVenuesSection venues={venues} onOpenVenue={jest.fn()} />);
    expect(screen.getByText('Where we meet')).toBeOnTheScreen();
    expect(screen.getByText('Turf · Andheri')).toBeOnTheScreen();
    expect(screen.getByText('Bandra')).toBeOnTheScreen();
    expect(screen.getByTestId('club-venue-address')).toHaveTextContent(
      'Turf Arena, Plot 4, Andheri, Mumbai, Maharashtra, 400053, India',
    );
    expect(screen.getByTestId('pod-map')).toBeOnTheScreen();
    expect(screen.getByTestId('club-venue-map-v1').props['aria-selected']).toBe(true);
    // No origin yet → no distance.
    expect(screen.queryByText(/ away/)).toBeNull();
  });

  it('needs no map switch for a single venue', () => {
    renderWithProviders(<ClubMeetupVenuesSection venues={[turf]} onOpenVenue={jest.fn()} />);
    expect(screen.queryByTestId('club-venue-map-v1')).toBeNull();
    expect(screen.getByTestId('club-venue-details-v1')).toBeOnTheScreen();
  });

  it('shows a distance only for venues with coordinates once located', async () => {
    renderWithProviders(<ClubMeetupVenuesSection venues={venues} onOpenVenue={jest.fn()} />);
    await locate();
    expect(screen.getByText(/^Turf · Andheri · .+ away$/)).toBeOnTheScreen();
    expect(screen.getByText('Bandra')).toBeOnTheScreen();
    // The locate control disappears once an origin is known.
    expect(screen.queryByTestId('club-venues-locate')).toBeNull();
  });

  it('stays idle when location permission is denied', async () => {
    (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({ granted: false });
    renderWithProviders(<ClubMeetupVenuesSection venues={venues} onOpenVenue={jest.fn()} />);
    await locate();
    expect(screen.queryByText(/ away/)).toBeNull();
    expect(screen.getByText('Show distance')).toBeOnTheScreen();
  });

  it('stays idle when the position lookup fails', async () => {
    (Location.getCurrentPositionAsync as jest.Mock).mockRejectedValue(new Error('gps'));
    renderWithProviders(<ClubMeetupVenuesSection venues={venues} onOpenVenue={jest.fn()} />);
    await locate();
    expect(screen.queryByText(/ away/)).toBeNull();
    expect(screen.getByText('Show distance')).toBeOnTheScreen();
  });

  it('swaps the address line when another venue is shown on the map', () => {
    renderWithProviders(<ClubMeetupVenuesSection venues={venues} onOpenVenue={jest.fn()} />);
    fireEvent.press(screen.getByTestId('club-venue-map-v2'));
    expect(screen.getByTestId('club-venue-address')).toHaveTextContent(
      'Club House, Lane 9, Wing B, Bandra, Mumbai, Maharashtra, 400050, India',
    );
    expect(screen.getByTestId('pod-map')).toBeOnTheScreen();
  });

  it('falls back to the city for a venue with no locality', () => {
    renderWithProviders(
      <ClubMeetupVenuesSection venues={[{ ...turf, locality: '' }]} onOpenVenue={jest.fn()} />,
    );
    expect(screen.getByText('Turf · Mumbai')).toBeOnTheScreen();
  });

  it('opens a venue from its row', () => {
    const onOpenVenue = jest.fn();
    renderWithProviders(<ClubMeetupVenuesSection venues={venues} onOpenVenue={onOpenVenue} />);
    fireEvent.press(screen.getByTestId('club-venue-details-v2'));
    expect(onOpenVenue).toHaveBeenCalledWith('v2');
  });
});
