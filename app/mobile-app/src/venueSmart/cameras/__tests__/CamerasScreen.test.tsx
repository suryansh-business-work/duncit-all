import { fireEvent, screen, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import {
  VenueCameraKind,
  VenueCameraPurpose,
  VenueCameraStatus,
  VenueCountingLineSide,
} from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { CamerasScreen } from '../CamerasScreen';
import { VenueSmartLiveSettingsDocument } from '../../live/queries';
import { VenueSmartCamerasDocument } from '../queries';
import { CAMERAS_SCREENS } from '../routes';
import { answerFrom, featureOff } from '../__fixtures__/cameras';

const mockRequest = jest.fn();
const mockNavigate = jest.fn();
let mockFocused = true;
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
  useIsFocused: () => mockFocused,
  useNavigation: () => ({
    navigate: mockNavigate,
    goBack: jest.fn(),
    canGoBack: () => true,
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
  last_heartbeat_at: '2026-12-17T08:00:00.000Z',
  counting_line:
    purpose === VenueCameraPurpose.Entry ? { in_side: VenueCountingLineSide.Left } : null,
  table_zones: [],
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
const LIVE = { venueLiveSettings: { venue_id: 'v1', mode: 'AUTO' } };
const lists = () => mockRequest.mock.calls.filter(([sent]) => sent === VenueSmartCamerasDocument);
const serve = (answers: [unknown, unknown][]) =>
  mockRequest.mockImplementation(
    answerFrom(new Map([[VenueSmartLiveSettingsDocument, LIVE], ...answers])),
  );

beforeEach(() => {
  mockRequest.mockReset();
  mockNavigate.mockReset();
  mockFocused = true;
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
    // Nothing to watch, and nothing to set about watching.
    expect(screen.queryByTestId('venue-smart-live')).toBeNull();
    expect(screen.queryByTestId('venue-smart-live-mode-toggle')).toBeNull();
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
    // A hairline between the rows, none above the first.
    expect(screen.getByTestId('venue-smart-camera-c1')).toHaveStyle({ borderTopWidth: 0 });
    expect(screen.getByTestId('venue-smart-camera-c2')).toHaveStyle({ borderTopWidth: 1 });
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

  it('shows a camera just added on the first return to the list', async () => {
    let sources: unknown[] = [];
    serve([[VenueSmartCamerasDocument, () => ({ venueCameraSources: { sources } })]]);
    const view = renderWithProviders(<CamerasScreen />);
    expect(await screen.findByText('No cameras yet')).toBeTruthy();
    expect(lists()).toHaveLength(1);
    mockFocused = false;
    view.rerender(<CamerasScreen />);
    sources = LIST.venueCameraSources.sources;
    mockFocused = true;
    view.rerender(<CamerasScreen />);
    expect(await screen.findByTestId('venue-smart-camera-c1')).toBeTruthy();
    expect(lists()).toHaveLength(2);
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
