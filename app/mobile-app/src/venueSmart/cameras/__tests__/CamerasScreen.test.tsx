import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import {
  VenueCameraKind,
  VenueCameraPurpose,
  VenueCameraStatus,
} from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { CamerasScreen } from '../CamerasScreen';
import { VenueSmartCamerasDocument } from '../queries';
import { CAMERAS_SCREENS } from '../routes';
import { answerFrom, featureOff } from '../__fixtures__/cameras';

const mockRequest = jest.fn();
const mockNavigate = jest.fn();
const mockFocus: (() => void)[] = [];
let mockFlags: { key: string; enabled: boolean }[] | undefined;

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false, error: null }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: mockNavigate,
    goBack: jest.fn(),
    canGoBack: () => true,
    addListener: (_event: string, listener: () => void) => {
      mockFocus.push(listener);
      return () => mockFocus.splice(mockFocus.indexOf(listener), 1);
    },
  }),
}));

const camera = (
  id: string,
  name: string,
  kind: VenueCameraKind,
  purpose: VenueCameraPurpose,
  status: VenueCameraStatus,
) => ({
  id,
  name,
  kind,
  purpose,
  status,
});
const LIST = {
  venueCameraSources: {
    sources: [
      camera(
        'c1',
        'Front door',
        VenueCameraKind.Phone,
        VenueCameraPurpose.Entry,
        VenueCameraStatus.Online,
      ),
      camera(
        'c2',
        'Window tables',
        VenueCameraKind.NvrChannel,
        VenueCameraPurpose.Tables,
        VenueCameraStatus.Lost,
      ),
      camera(
        'c3',
        'Back door',
        VenueCameraKind.Ip,
        VenueCameraPurpose.Entry,
        VenueCameraStatus.Offline,
      ),
      camera(
        'c4',
        'Bar',
        VenueCameraKind.Rtsp,
        VenueCameraPurpose.Tables,
        VenueCameraStatus.Paused,
      ),
    ],
  },
};
const serve = (answers: [unknown, unknown][]) =>
  mockRequest.mockImplementation(answerFrom(new Map(answers)));

beforeEach(() => {
  mockRequest.mockReset();
  mockNavigate.mockReset();
  mockFocus.length = 0;
  mockFlags = [{ key: VENUE_SMART_FLAGS.PHONE_CAMERAS, enabled: true }];
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('Cameras', () => {
  it('is switched off while neither phone nor network cameras are on', () => {
    mockFlags = [{ key: VENUE_SMART_FLAGS.FOOTFALL, enabled: true }];
    renderWithProviders(<CamerasScreen />);
    expect(screen.getByText('This is switched off')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('opens with network cameras alone switched on', async () => {
    mockFlags = [{ key: VENUE_SMART_FLAGS.NETWORK_CAMERAS, enabled: true }];
    serve([[VenueSmartCamerasDocument, { venueCameraSources: { sources: [] } }]]);
    renderWithProviders(<CamerasScreen />);
    expect(await screen.findByText('No cameras yet')).toBeTruthy();
  });

  it('lists every camera with what it watches, its kind and a distinct word for a lost connection and lost video', async () => {
    serve([[VenueSmartCamerasDocument, LIST]]);
    renderWithProviders(<CamerasScreen />);
    const door = await screen.findByTestId('venue-smart-camera-c1');
    expect(within(door).getByText('Door · Another phone')).toBeTruthy();
    expect(within(door).getByText('Online')).toBeTruthy();
    expect(
      within(screen.getByTestId('venue-smart-camera-c2')).getByText('Tables · DVR / NVR channel'),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId('venue-smart-camera-c2-status')).getByText('Video lost'),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId('venue-smart-camera-c3-status')).getByText('Connection lost'),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId('venue-smart-camera-c4')).getByText('Tables · RTSP stream'),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId('venue-smart-camera-c4-status')).getByText('Paused'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Back door, Door · IP camera, Connection lost')).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartCamerasDocument,
      { venue_id: 'v1' },
      { auth: true },
    );
  });

  it('opens a camera and the add flow', async () => {
    serve([[VenueSmartCamerasDocument, LIST]]);
    renderWithProviders(<CamerasScreen />);
    fireEvent.press(await screen.findByTestId('venue-smart-camera-c2'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueSmartCamera', { id: 'c2' });
    fireEvent.press(screen.getByTestId('venue-smart-cameras-add'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueSmartAddCamera');
  });

  it('reloads the list on coming back to it, not on first showing', async () => {
    serve([[VenueSmartCamerasDocument, LIST]]);
    renderWithProviders(<CamerasScreen />);
    await screen.findByTestId('venue-smart-camera-c1');
    await act(async () => mockFocus.forEach((listener) => listener()));
    expect(mockRequest).toHaveBeenCalledTimes(1);
    await act(async () => mockFocus.forEach((listener) => listener()));
    expect(mockRequest).toHaveBeenCalledTimes(2);
  });

  it('shows the switched-off note when the server refuses, and Retry after a failure', async () => {
    serve([[VenueSmartCamerasDocument, featureOff()]]);
    const view = renderWithProviders(<CamerasScreen />);
    expect(await screen.findByText('This is switched off')).toBeTruthy();
    view.unmount();
    serve([[VenueSmartCamerasDocument, new Error('Network request failed')]]);
    renderWithProviders(<CamerasScreen />);
    fireEvent.press(await screen.findByTestId('venue-smart-cameras-retry'));
    expect(mockRequest).toHaveBeenCalledTimes(3);
  });

  it('registers each camera screen on the stack', () => {
    expect(Object.keys(CAMERAS_SCREENS)).toEqual([
      'VenueSmartCameras',
      'VenueSmartAddCamera',
      'VenueSmartCamera',
      'VenueSmartCameraLine',
      'VenueSmartTableZones',
    ]);
    expect(CAMERAS_SCREENS.VenueSmartCameras).toBe(CamerasScreen);
  });
});
