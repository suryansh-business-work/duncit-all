import { fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { VenueCameraKind, VenueCameraPurpose } from '@/generated/graphql/graphql';
import { MobileStudioAppsDocument } from '@/graphql/studio-apps';
import { renderWithProviders } from '@/utils/test-utils';

import {
  CreateVenueSmartPairingCodeDocument,
  VenueSmartDevicesDocument,
} from '../../devices/queries';
import { AddCameraScreen } from '../AddCameraScreen';
import { VenueSmartCamerasDocument } from '../queries';
import {
  answerFrom,
  CAMERA_PHONE,
  featureOff,
  NO_CAMERAS,
  pairingCode,
  PROCESSOR,
} from '../__fixtures__/cameras';

const mockRequest = jest.fn();
const mockNavigate = jest.fn();
const mockReplace = jest.fn();
let mockFlags: { key: string; enabled: boolean }[] | undefined;
let mockLanSupported = false;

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
    replace: mockReplace,
    goBack: jest.fn(),
    canGoBack: () => true,
  }),
}));
jest.mock('@/venueSmart/cameras/useLanCameraDiscovery', () => ({
  useLanCameraDiscovery: () => ({
    ...jest.requireActual('@/venueSmart/cameras/useLanCameraDiscovery').useLanCameraDiscovery(),
    supported: mockLanSupported,
  }),
}));

const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));
const DEVICES = { venueDevices: { management: [], local_ai: [CAMERA_PHONE, PROCESSOR] } };
const serve = (answers: [unknown, unknown][]) =>
  mockRequest.mockImplementation(
    answerFrom(
      new Map([
        [VenueSmartCamerasDocument, NO_CAMERAS],
        [CreateVenueSmartPairingCodeDocument, pairingCode()],
        ...answers,
      ]),
    ),
  );
const next = () => fireEvent.press(screen.getByTestId('venue-smart-camera-next'));
/** Another phone's last step is a QR; "already added" picks one by hand instead. */
const useAdded = () => fireEvent.press(screen.getByTestId('venue-smart-pair-camera-added'));

beforeEach(() => {
  mockRequest.mockReset();
  mockNavigate.mockReset();
  mockReplace.mockReset();
  mockLanSupported = false;
  mockFlags = on(
    VENUE_SMART_FLAGS.PHONE_CAMERAS,
    VENUE_SMART_FLAGS.DEVICES,
    VENUE_SMART_FLAGS.FOOTFALL,
  );
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('Add a camera: step one, the kind', () => {
  it('offers only the kinds switched on, and explains that this phone is set up on itself', async () => {
    serve([
      [
        MobileStudioAppsDocument,
        {
          studioApps: [
            {
              studio: 'venue',
              name: 'Venue Studio',
              mode: 'VENUE',
              play_store_url: 'https://play.google.com/store/apps/details?id=com.duncit.venue',
              app_store_url: null,
            },
          ],
        },
      ],
    ]);
    renderWithProviders(<AddCameraScreen />);
    expect(screen.queryByTestId('venue-smart-camera-get-studio')).toBeNull();
    expect(screen.getByTestId('venue-smart-camera-step')).toHaveTextContent('Step 1 of 3');
    expect(screen.getByText('This phone')).toBeTruthy();
    expect(screen.getByText('Another phone')).toBeTruthy();
    expect(screen.queryByText('IP camera')).toBeNull();
    expect(screen.getByTestId('venue-smart-camera-next')).toBeDisabled();
    fireEvent.press(screen.getByTestId('venue-smart-camera-kind-THIS_PHONE'));
    expect(screen.getByTestId('venue-smart-camera-this-phone')).toHaveTextContent(
      /tap Add a camera and choose This phone/,
    );
    expect(screen.queryByTestId('venue-smart-camera-next')).toBeNull();
    // The Duncit app cannot film: it offers the way to get Venue Studio, from the store links.
    expect(await screen.findByText('Get the Venue Studio app')).toBeTruthy();
    expect(screen.getByTestId('venue-smart-camera-get-studio-play')).toBeTruthy();
    fireEvent.press(screen.getByTestId('venue-smart-camera-kind-PHONE'));
    expect(screen.getByTestId('venue-smart-camera-next')).toBeEnabled();
  });

  it('lists IP, RTSP and recorder cameras when network cameras are on, and phones not', () => {
    mockFlags = on(VENUE_SMART_FLAGS.NETWORK_CAMERAS);
    renderWithProviders(<AddCameraScreen />);
    expect(screen.getByText('IP camera')).toBeTruthy();
    expect(screen.getByText('RTSP stream')).toBeTruthy();
    expect(screen.getByText('DVR / NVR channel')).toBeTruthy();
    expect(screen.queryByText('This phone')).toBeNull();
  });
});

describe('Add a camera: step two, what it watches', () => {
  it('says counting is off when neither door counting nor table watching is on, and goes back', () => {
    mockFlags = on(VENUE_SMART_FLAGS.PHONE_CAMERAS);
    renderWithProviders(<AddCameraScreen />);
    fireEvent.press(screen.getByTestId(`venue-smart-camera-kind-${VenueCameraKind.Phone}`));
    next();
    expect(screen.getByTestId('venue-smart-camera-purpose-off')).toBeTruthy();
    expect(screen.getByTestId('venue-smart-camera-next')).toBeDisabled();
    fireEvent.press(screen.getByTestId('venue-smart-camera-back'));
    expect(screen.getByTestId('venue-smart-camera-step')).toHaveTextContent('Step 1 of 3');
  });

  it('offers tables while table watching is on', () => {
    mockFlags = on(VENUE_SMART_FLAGS.PHONE_CAMERAS, VENUE_SMART_FLAGS.TABLE_MONITORING);
    renderWithProviders(<AddCameraScreen />);
    fireEvent.press(screen.getByTestId(`venue-smart-camera-kind-${VenueCameraKind.Phone}`));
    next();
    expect(screen.getByText('Tables')).toBeTruthy();
    expect(screen.queryByText('Door')).toBeNull();
  });
});

describe('Add a camera: the device to run it', () => {
  it('sends the owner to pair one when none is paired', async () => {
    serve([[VenueSmartDevicesDocument, { venueDevices: { management: [], local_ai: [] } }]]);
    renderWithProviders(<AddCameraScreen />);
    fireEvent.press(screen.getByTestId(`venue-smart-camera-kind-${VenueCameraKind.Phone}`));
    next();
    fireEvent.press(screen.getByTestId(`venue-smart-camera-purpose-${VenueCameraPurpose.Entry}`));
    next();
    useAdded();
    fireEvent.press(await screen.findByTestId('venue-smart-camera-pair'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueSmartDevices');
  });

  it('says devices are switched off when the server says so', async () => {
    serve([[VenueSmartDevicesDocument, featureOff()]]);
    renderWithProviders(<AddCameraScreen />);
    fireEvent.press(screen.getByTestId(`venue-smart-camera-kind-${VenueCameraKind.Phone}`));
    next();
    fireEvent.press(screen.getByTestId(`venue-smart-camera-purpose-${VenueCameraPurpose.Entry}`));
    next();
    useAdded();
    expect(await screen.findByTestId('venue-smart-camera-devices-off')).toHaveTextContent(
      /switched off for your venue/,
    );
  });

  it('offers Retry when the devices could not load', async () => {
    serve([[VenueSmartDevicesDocument, new Error('Network request failed')]]);
    renderWithProviders(<AddCameraScreen />);
    fireEvent.press(screen.getByTestId(`venue-smart-camera-kind-${VenueCameraKind.Phone}`));
    next();
    fireEvent.press(screen.getByTestId(`venue-smart-camera-purpose-${VenueCameraPurpose.Entry}`));
    next();
    useAdded();
    serve([[VenueSmartDevicesDocument, DEVICES]]);
    fireEvent.press(await screen.findByTestId('venue-smart-camera-devices-retry'));
    expect(await screen.findByTestId('venue-smart-camera-device-d3')).toBeTruthy();
  });
});
