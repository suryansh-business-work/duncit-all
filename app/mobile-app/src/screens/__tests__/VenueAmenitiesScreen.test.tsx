import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { VenueStatus } from '@/generated/graphql/graphql';
import {
  UpdateVenueSetupDocument,
  VenueSetupConfigDocument,
  VenueSetupDocument,
} from '@/graphql/venue-setup';
import { useVenuesWithSettings } from '@/hooks/useVenuesWithSettings';
import { VenueAmenitiesScreen } from '@/screens/VenueSetupScreens/VenueAmenitiesScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/components/AppHeader', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return { AppHeader: () => <V testID="app-header-stub" /> };
});
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn() }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useVenuesWithSettings', () => ({ useVenuesWithSettings: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;
const mockedVenues = useVenuesWithSettings as jest.Mock;

const frameVenue = {
  id: 'v1',
  venue_name: 'Blue Cafe',
  city: 'Pune',
  status: 'APPROVED',
  settings: { operating_hours: { open: '10:00', close: '22:00' }, weekly_off_days: [] },
};

const baseVenue = {
  id: 'v1',
  status: VenueStatus.Approved,
  venue_type: 'Cafe',
  capacity_items: [],
  amenities: ['WiFi', 'Board games'],
  facilities: [],
  security: ['CCTV'],
};
let setupVenue = baseVenue;
const config = {
  venue_types: ['Cafe'],
  capacity_item_limit: 5,
  amenities: ['WiFi', 'Air conditioning'],
  facilities: ['Parking', 'Lift'],
  security: ['CCTV', 'Guard'],
  own_option_limit: 2,
  own_option_max_length: 12,
};

type Handler = (variables: Record<string, unknown>) => unknown;
let handlers: Map<unknown, Handler>;
const saves = () => mockRequest.mock.calls.filter(([doc]) => doc === UpdateVenueSetupDocument);

beforeEach(() => {
  jest.clearAllMocks();
  setupVenue = baseVenue;
  handlers = new Map<unknown, Handler>([
    [VenueSetupDocument, () => ({ myVenue: setupVenue })],
    [VenueSetupConfigDocument, () => ({ venueRegistrationConfig: config })],
    [UpdateVenueSetupDocument, () => ({ updateVenueSetup: { id: 'v1' } })],
  ]);
  mockRequest.mockImplementation(async (document: unknown, variables: Record<string, unknown>) =>
    handlers.get(document)?.(variables),
  );
  mockedVenues.mockReturnValue({
    venues: [frameVenue],
    venue: frameVenue,
    venueId: 'v1',
    selectVenue: jest.fn(),
    isLoading: false,
    error: null,
    refetch: jest.fn(),
  });
});

const mount = async () => {
  renderWithProviders(<VenueAmenitiesScreen />);
  await screen.findByTestId('venue-amenities');
};

describe('VenueAmenitiesScreen — picking from the catalogue', () => {
  it('ticks what the venue has, shows its own entries, and keeps Save off until a change', async () => {
    await mount();
    expect(screen.getByTestId('venue-amenities-screen-title')).toHaveTextContent(
      'Amenities & Security',
    );
    expect(screen.getByTestId('amenity-amenities-WiFi').props['aria-checked']).toBe(true);
    expect(screen.getByTestId('amenity-amenities-Air conditioning').props['aria-checked']).toBe(
      false,
    );
    expect(screen.getByTestId('amenity-amenities-own-Board games')).toBeOnTheScreen();
    expect(screen.getByTestId('amenity-security-CCTV').props['aria-checked']).toBe(true);
    expect(screen.getByTestId('venue-amenities-save')).toBeDisabled();
  });

  it('puts each list’s Add in the same row as its choices', async () => {
    await mount();
    const row = screen.getByLabelText('Amenities');
    expect(row).toContainElement(screen.getByTestId('amenity-amenities-WiFi'));
    expect(row).toContainElement(screen.getByTestId('amenity-amenities-add'));
  });

  it('saves the three lists together after toggling and removing', async () => {
    await mount();
    fireEvent.press(screen.getByTestId('amenity-amenities-WiFi'));
    fireEvent.press(screen.getByTestId('amenity-facilities-Lift'));
    fireEvent.press(screen.getByTestId('amenity-amenities-own-Board games'));
    expect(screen.queryByTestId('amenity-amenities-own-Board games')).toBeNull();
    fireEvent.press(screen.getByTestId('venue-amenities-save'));
    await waitFor(() => expect(screen.getByTestId('venue-amenities-saved')).toBeOnTheScreen());
    expect(saves()).toEqual([
      [
        UpdateVenueSetupDocument,
        { venue_id: 'v1', input: { amenities: [], facilities: ['Lift'], security: ['CCTV'] } },
        { auth: true },
      ],
    ]);
    expect(screen.getByTestId('venue-amenities-save')).toBeDisabled();
  });

  it('says why the server refused the lists', async () => {
    handlers.set(UpdateVenueSetupDocument, () => {
      throw new Error('Venue is suspended');
    });
    await mount();
    fireEvent.press(screen.getByTestId('amenity-security-Guard'));
    fireEvent.press(screen.getByTestId('venue-amenities-save'));
    expect(await screen.findByTestId('venue-amenities-error')).toHaveTextContent(
      'Venue is suspended',
    );
    expect(screen.queryByTestId('venue-amenities-saved')).toBeNull();
  });
});

describe('VenueAmenitiesScreen — search', () => {
  it('narrows every list with one search, and says when a list has nothing', async () => {
    await mount();
    fireEvent.changeText(screen.getByTestId('venue-amenities-search'), 'park');
    expect(screen.getByTestId('amenity-facilities-Parking')).toBeOnTheScreen();
    expect(screen.queryByTestId('amenity-facilities-Lift')).toBeNull();
    expect(screen.queryByTestId('amenity-amenities-WiFi')).toBeNull();
    expect(screen.getByTestId('amenity-amenities-no-match')).toHaveTextContent(
      'Nothing matches “park”.',
      {
        exact: false,
      },
    );
    expect(screen.queryByTestId('amenity-facilities-no-match')).toBeNull();
    fireEvent.press(screen.getByTestId('venue-amenities-search-clear'));
    expect(screen.getByTestId('amenity-amenities-WiFi')).toBeOnTheScreen();
  });

  it('offers the unmatched search as the new entry and adds it', async () => {
    await mount();
    fireEvent.changeText(screen.getByTestId('venue-amenities-search'), 'Bar');
    fireEvent.press(screen.getByTestId('amenity-facilities-add'));
    expect(screen.getByTestId('field-entry').props.value).toBe('Bar');
    fireEvent.press(screen.getByTestId('amenity-facilities-add-form-check'));
    expect(await screen.findByTestId('amenity-facilities-own-Bar')).toBeOnTheScreen();
    expect(screen.queryByTestId('amenity-facilities-add-form')).toBeNull();
  });
});

describe('VenueAmenitiesScreen — entries of the venue’s own', () => {
  it('needs a name, refuses one too long or already listed, and closes on cancel', async () => {
    await mount();
    fireEvent.press(screen.getByTestId('amenity-amenities-add'));
    expect(screen.getByText('Up to 12 characters. Added to this venue only.')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('amenity-amenities-add-form-check'));
    expect(await screen.findByText('Type a name to add')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('field-entry'), 'An outdoor garden');
    fireEvent.press(screen.getByTestId('amenity-amenities-add-form-check'));
    expect(await screen.findByText('Keep it to 12 characters or fewer')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('field-entry'), ' wifi ');
    fireEvent.press(screen.getByTestId('amenity-amenities-add-form-check'));
    expect(await screen.findByText('Already on this list')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('amenity-amenities-add-form-close'));
    expect(screen.queryByTestId('amenity-amenities-add-form')).toBeNull();
    expect(screen.getByTestId('amenity-amenities-add')).toBeOnTheScreen();
  });

  it('picks the catalogue option when the typed name is one of them', async () => {
    await mount();
    fireEvent.press(screen.getByTestId('amenity-security-add'));
    fireEvent.changeText(screen.getByTestId('field-entry'), 'guard');
    fireEvent.press(screen.getByTestId('amenity-security-add-form-check'));
    await waitFor(() =>
      expect(screen.getByTestId('amenity-security-Guard').props['aria-checked']).toBe(true),
    );
    expect(screen.queryByTestId('amenity-security-own-guard')).toBeNull();
  });

  it('stops adding at the limit and hides the length hint when the config sets no cap', async () => {
    setupVenue = { ...baseVenue, amenities: ['Board games', 'Library'] };
    handlers.set(VenueSetupConfigDocument, () => ({
      venueRegistrationConfig: { ...config, own_option_max_length: null },
    }));
    await mount();
    expect(screen.getByTestId('amenity-amenities-limit')).toHaveTextContent(
      'You have added 2 of your own here. Remove one to add another.',
    );
    expect(screen.queryByTestId('amenity-amenities-add')).toBeNull();
    fireEvent.press(screen.getByTestId('amenity-facilities-add'));
    expect(screen.queryByText(/Added to this venue only/)).toBeNull();
  });
});
