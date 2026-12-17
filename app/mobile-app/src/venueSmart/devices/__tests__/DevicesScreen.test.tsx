import { fireEvent, screen, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { renderWithProviders } from '@/utils/test-utils';

import { DevicesScreen } from '../DevicesScreen';
import { DEVICES_SCREENS } from '../routes';
import { VenueSmartDevicesDocument } from '../queries';
import { answerFrom, featureOff } from '../../cameras/__fixtures__/cameras';
import { EMPTY, LIST } from '../__fixtures__/devices';

const mockRequest = jest.fn();
let mockWarn: jest.SpyInstance;
let mockFlags: { key: string; enabled: boolean }[] | undefined;
let mockVenues = { venueId: 'v1' as string | null, isLoading: false, error: null as string | null };
const mockUseMyVenues = jest.fn(() => mockVenues);

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@/hooks/useMyVenues', () => ({ useMyVenues: () => mockUseMyVenues() }));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true }),
}));

const serve = (answers: Map<unknown, unknown>) =>
  mockRequest.mockImplementation(answerFrom(answers));

beforeEach(() => {
  mockRequest.mockReset();
  mockWarn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  mockWarn.mockClear();
  mockFlags = [{ key: VENUE_SMART_FLAGS.DEVICES, enabled: true }];
  mockVenues = { venueId: 'v1', isLoading: false, error: null };
  mockUseMyVenues.mockClear();
});

describe('Phones and tablets: states', () => {
  it('says it is switched off while the devices flag is off, and asks nothing', () => {
    mockFlags = [];
    renderWithProviders(<DevicesScreen />);
    expect(screen.getByText('This is switched off')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('waits for the venue, then explains when the owner has none', () => {
    mockVenues = { venueId: null, isLoading: true, error: null };
    const view = renderWithProviders(<DevicesScreen />);
    expect(screen.getByTestId('venue-smart-devices-screen-venue-loading')).toBeTruthy();
    mockVenues = { venueId: null, isLoading: false, error: null };
    view.rerender(<DevicesScreen />);
    expect(screen.getByText('Add your venue first')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('offers Retry when the venues could not load, and loads them again', () => {
    mockVenues = { venueId: null, isLoading: false, error: 'offline' };
    renderWithProviders(<DevicesScreen />);
    expect(screen.getByText('We could not load this')).toBeTruthy();
    const calls = mockUseMyVenues.mock.calls.length;
    mockVenues = { venueId: 'v1', isLoading: false, error: null };
    serve(new Map([[VenueSmartDevicesDocument, EMPTY]]));
    fireEvent.press(screen.getByTestId('venue-smart-devices-screen-venue-retry'));
    expect(mockUseMyVenues.mock.calls.length).toBeGreaterThan(calls);
  });

  it('shows a plain error with Retry when the list fails, logs it without the payload, and recovers', async () => {
    serve(new Map([[VenueSmartDevicesDocument, new Error('Network request failed')]]));
    renderWithProviders(<DevicesScreen />);
    expect(await screen.findByText('We could not load this')).toBeTruthy();
    expect(mockWarn).toHaveBeenCalledWith('venue-smart', 'loadDevices', {
      code: null,
      message: 'Network request failed',
    });
    serve(new Map([[VenueSmartDevicesDocument, LIST]]));
    fireEvent.press(screen.getByTestId('venue-smart-devices-retry'));
    expect(await screen.findByText('Front counter')).toBeTruthy();
  });

  it('shows the switched-off note when the server says the feature is off', async () => {
    serve(new Map([[VenueSmartDevicesDocument, featureOff()]]));
    renderWithProviders(<DevicesScreen />);
    expect(await screen.findByText('This is switched off')).toBeTruthy();
    expect(mockWarn).not.toHaveBeenCalled();
  });

  it('says there are no devices yet on an empty list', async () => {
    serve(new Map([[VenueSmartDevicesDocument, EMPTY]]));
    renderWithProviders(<DevicesScreen />);
    expect(await screen.findByText('No phones or tablets yet')).toBeTruthy();
    expect(screen.queryByTestId('venue-smart-devices-management')).toBeNull();
  });
});

describe('Phones and tablets: the list', () => {
  it('is the screen registered for Phones and tablets', () => {
    expect(DEVICES_SCREENS.VenueSmartDevices).toBe(DevicesScreen);
  });

  it('groups the devices, names each role in plain words and shows who is online', async () => {
    serve(new Map([[VenueSmartDevicesDocument, LIST]]));
    renderWithProviders(<DevicesScreen />);
    const management = await screen.findByTestId('venue-smart-devices-management');
    expect(within(management).getByText('Counter and kitchen')).toBeTruthy();
    expect(within(management).getByText('Counter')).toBeTruthy();
    expect(within(management).getByText('Kitchen')).toBeTruthy();
    expect(
      within(screen.getByTestId('venue-smart-devices-local-ai')).getByText('Camera'),
    ).toBeTruthy();
    expect(within(screen.getByTestId('venue-smart-device-d1')).getByText('Online')).toBeTruthy();
    expect(
      within(screen.getByTestId('venue-smart-device-d2')).getByText('Not seen yet'),
    ).toBeTruthy();
    expect(within(screen.getByTestId('venue-smart-device-d3')).getByText(/^Seen /)).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartDevicesDocument,
      { venue_id: 'v1' },
      { auth: true },
    );
  });
});
