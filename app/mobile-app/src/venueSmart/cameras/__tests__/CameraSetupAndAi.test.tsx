import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { renderWithProviders } from '@/utils/test-utils';

import { CameraDetailScreen } from '../CameraDetailScreen';
import { SetVenueSmartCameraSettingsDocument, VenueSmartCameraDocument } from '../queries';
import { answerFrom, DOOR_CAMERA, DOOR_LINE, TABLE_CAMERA } from '../__fixtures__/cameras';

const mockRequest = jest.fn();
const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
let mockId = 'c1';

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({
  usePublicFeatureFlags: () => [{ key: 'venue_smart_phone_cameras', enabled: true }],
}));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false, error: null }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: () => true,
  useNavigation: () => ({
    navigate: mockNavigate,
    goBack: mockGoBack,
    canGoBack: () => true,
  }),
  useRoute: () => ({ params: { id: mockId } }),
}));

const serve = (answers: [unknown, unknown][]) =>
  mockRequest.mockImplementation(answerFrom(new Map(answers)));
/** The settings, the rename and the delete wait behind one tap. */
const openMore = async () => fireEvent.press(await screen.findByTestId('venue-smart-camera-more'));

beforeEach(() => {
  mockRequest.mockReset();
  mockNavigate.mockReset();
  mockGoBack.mockReset();
  mockId = 'c1';
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('A camera: its line or its tables', () => {
  it('opens the counting line of a door camera, saying whether it is drawn', async () => {
    serve([
      [
        VenueSmartCameraDocument,
        { venueCameraSource: { ...DOOR_CAMERA, counting_line: DOOR_LINE } },
      ],
    ]);
    renderWithProviders(<CameraDetailScreen />);
    const setup = await screen.findByTestId('venue-smart-camera-setup');
    expect(within(setup).getByText('Drawn. Tap to change it.')).toBeTruthy();
    fireEvent.press(setup);
    expect(mockNavigate).toHaveBeenCalledWith('VenueSmartCameraLine', { id: 'c1' });
  });

  it('says a door line is missing', async () => {
    serve([[VenueSmartCameraDocument, { venueCameraSource: DOOR_CAMERA }]]);
    renderWithProviders(<CameraDetailScreen />);
    expect(
      await screen.findByText('Not drawn yet. Counting starts once you draw it.'),
    ).toBeTruthy();
  });

  it('opens a table camera’s zones, with how many tables it watches', async () => {
    mockId = 'c2';
    serve([[VenueSmartCameraDocument, { venueCameraSource: TABLE_CAMERA }]]);
    renderWithProviders(<CameraDetailScreen />);
    fireEvent.press(await screen.findByText('Tables watched: 1'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueSmartTableZones', { id: 'c2' });
  });

  it('says a table camera has no tables yet', async () => {
    mockId = 'c2';
    serve([
      [VenueSmartCameraDocument, { venueCameraSource: { ...TABLE_CAMERA, table_zones: [] } }],
    ]);
    renderWithProviders(<CameraDetailScreen />);
    expect(await screen.findByText('No tables yet. Tap to mark them.')).toBeTruthy();
  });
});

describe('A camera: its local AI', () => {
  const settingsSaved = (vars: { settings: typeof DOOR_CAMERA.settings }) => ({
    setVenueCameraSettings: { ...DOOR_CAMERA, settings: vars.settings },
  });

  it('saves how often it looks and each switch at once, sending the whole list', async () => {
    const save = jest.fn(settingsSaved);
    serve([
      [VenueSmartCameraDocument, { venueCameraSource: DOOR_CAMERA }],
      [SetVenueSmartCameraSettingsDocument, save],
    ]);
    renderWithProviders(<CameraDetailScreen />);
    // Nothing to set up is on screen until it is asked for.
    await screen.findByTestId('venue-smart-camera-setup');
    expect(screen.queryByTestId('venue-smart-camera-speed-10')).toBeNull();
    await openMore();
    expect(screen.queryByTestId('venue-smart-camera-more')).toBeNull();
    expect(screen.getByTestId('venue-smart-camera-speed-10').props['aria-checked']).toBe(true);
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-camera-speed-15')));
    expect(save).toHaveBeenLastCalledWith({
      id: 'c1',
      settings: { ...DOOR_CAMERA.settings, fps: 15 },
    });
    expect(screen.getByTestId('venue-smart-camera-speed-15').props['aria-checked']).toBe(true);
    await act(async () =>
      fireEvent(
        screen.getByTestId('venue-smart-camera-setting-microphone-switch'),
        'valueChange',
        true,
      ),
    );
    expect(save).toHaveBeenLastCalledWith({
      id: 'c1',
      settings: { ...DOOR_CAMERA.settings, fps: 15, microphone: true },
    });
  });

  it('keeps the old setting and says why when saving fails', async () => {
    serve([
      [VenueSmartCameraDocument, { venueCameraSource: DOOR_CAMERA }],
      [SetVenueSmartCameraSettingsDocument, new Error('')],
    ]);
    renderWithProviders(<CameraDetailScreen />);
    await openMore();
    await act(async () => fireEvent.press(screen.getByTestId('venue-smart-camera-speed-5')));
    expect(screen.getByTestId('venue-smart-camera-settings-error')).toHaveTextContent(
      'That did not save. Please try again.',
    );
    expect(screen.getByTestId('venue-smart-camera-speed-10').props['aria-checked']).toBe(true);
  });
});
