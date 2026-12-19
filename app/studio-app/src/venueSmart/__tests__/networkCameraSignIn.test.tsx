import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { VenueCameraKind, VenueCameraPurpose } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';
import {
  CreateVenueSmartPairingCodeDocument,
  VenueSmartDevicesDocument,
} from '@/venueSmart/devices/queries';
import { AddCameraScreen } from '@/venueSmart/cameras/AddCameraScreen';
import { CameraDetailScreen } from '@/venueSmart/cameras/CameraDetailScreen';
import {
  DeleteVenueSmartCameraDocument,
  SaveVenueSmartCameraDocument,
  VenueSmartCameraDocument,
  VenueSmartCamerasDocument,
} from '@/venueSmart/cameras/queries';
import {
  answerFrom,
  CAMERA_PHONE,
  PROCESSOR,
  TABLE_CAMERA,
} from '@/venueSmart/cameras/__fixtures__/cameras';

/*
  The member app's camera set-up running inside Venue Studio, with this app's
  overrides (jest.config.js): the sign-in is typed here, kept in this phone's
  secure store and never sent; "This phone" makes this phone the camera.
*/

const mockRequest = jest.fn();
const mockNavigate = jest.fn();
const mockReplace = jest.fn();
const mockStore = new Map<string, string>();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/services/secure-storage', () => ({
  getItem: async (key: string) => mockStore.get(key) ?? null,
  setItem: async (key: string, value: string) => void mockStore.set(key, value),
  removeItem: async (key: string) => void mockStore.delete(key),
}));
const mockFlags = [
  VENUE_SMART_FLAGS.PHONE_CAMERAS,
  VENUE_SMART_FLAGS.NETWORK_CAMERAS,
  VENUE_SMART_FLAGS.DEVICES,
  VENUE_SMART_FLAGS.FOOTFALL,
].map((key) => ({ key, enabled: true }));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false, error: null }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  // The live picture has its own suites: here the screen is not in front, so it opens nothing.
  useIsFocused: () => false,
  useNavigation: () => ({
    navigate: mockNavigate,
    replace: mockReplace,
    goBack: jest.fn(),
    canGoBack: () => true,
    addListener: () => () => undefined,
  }),
  useRoute: () => ({ params: { id: 'c2' } }),
}));

let mockScan: ((result: { data: string }) => void) | undefined;
jest.mock('expo-camera', () => ({
  useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
  CameraView: ({ onBarcodeScanned }: { onBarcodeScanned: typeof mockScan }) => {
    mockScan = onBarcodeScanned;
    return null;
  },
}));

const PASSWORD = 'Venue#2026';
const DEVICES = { venueDevices: { management: [], local_ai: [CAMERA_PHONE, PROCESSOR] } };
const next = () => fireEvent.press(screen.getByTestId('venue-smart-camera-next'));
const pickKind = (kind: string) =>
  fireEvent.press(screen.getByTestId(`venue-smart-camera-kind-${kind}`));

beforeEach(() => {
  mockStore.clear();
  mockNavigate.mockReset();
  mockReplace.mockReset();
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

it('starts this phone as a camera under This phone, not the store card', async () => {
  mockRequest.mockImplementation(
    answerFrom(
      new Map<unknown, unknown>([
        [VenueSmartDevicesDocument, DEVICES],
        [VenueSmartCamerasDocument, { venueCameraSources: { sources: [] } }],
      ]),
    ),
  );
  renderWithProviders(<AddCameraScreen />);
  pickKind('THIS_PHONE');
  expect(screen.queryByTestId('venue-smart-camera-get-studio')).toBeNull();
  await act(async () => fireEvent.press(screen.getByTestId('venue-smart-camera-count-here')));
  expect(mockRequest).toHaveBeenCalledWith(
    CreateVenueSmartPairingCodeDocument,
    expect.objectContaining({ input: expect.objectContaining({ venue_id: 'v1' }) }),
    { auth: true },
  );
});

it('keeps a network camera’s sign-in on this phone and never sends it', async () => {
  const save = jest.fn(() => ({ saveVenueCameraSource: { id: 'c9' } }));
  mockRequest.mockImplementation(
    answerFrom(
      new Map<unknown, unknown>([
        [VenueSmartDevicesDocument, DEVICES],
        [SaveVenueSmartCameraDocument, save],
      ]),
    ),
  );
  renderWithProviders(<AddCameraScreen />);
  pickKind(VenueCameraKind.Ip);
  next();
  fireEvent.press(screen.getByTestId(`venue-smart-camera-purpose-${VenueCameraPurpose.Entry}`));
  next();
  await screen.findByTestId('venue-smart-camera-device');
  fireEvent.changeText(screen.getByTestId('field-name'), 'Gate');
  fireEvent.press(screen.getByTestId('venue-smart-camera-device-d4'));
  fireEvent.changeText(screen.getByTestId('field-host'), '192.168.1.20');
  fireEvent.changeText(screen.getByTestId('field-username'), 'admin');
  fireEvent.changeText(screen.getByTestId('field-password'), PASSWORD);
  await act(async () => next());

  expect(mockStore.get('venue-smart-camera.192.168.1.20_554')).toBe(
    JSON.stringify({ username: 'admin', password: PASSWORD }),
  );
  expect(save).toHaveBeenCalledWith({
    input: expect.objectContaining({
      network: { host: '192.168.1.20', port: null, path: null, channel: null },
    }),
  });
  const sent = JSON.stringify(mockRequest.mock.calls);
  expect(sent).not.toContain(PASSWORD);
  expect(sent).not.toContain('username');
  expect(mockReplace).toHaveBeenCalledWith('VenueSmartCamera', { id: 'c9' });
});

it('adds a camera from its set-up QR, its password going only into this phone’s store', async () => {
  const save = jest.fn(() => ({ saveVenueCameraSource: { id: 'c9' } }));
  mockRequest.mockReset().mockImplementation(
    answerFrom(
      new Map<unknown, unknown>([
        [VenueSmartDevicesDocument, DEVICES],
        [SaveVenueSmartCameraDocument, save],
      ]),
    ),
  );
  renderWithProviders(<AddCameraScreen />);
  pickKind(VenueCameraKind.Ip);
  next();
  fireEvent.press(screen.getByTestId(`venue-smart-camera-purpose-${VenueCameraPurpose.Entry}`));
  next();
  await screen.findByTestId('venue-smart-camera-device');
  fireEvent.changeText(screen.getByTestId('field-name'), 'Gate');
  fireEvent.press(screen.getByTestId('venue-smart-camera-device-d4'));
  fireEvent.press(screen.getByTestId('venue-smart-camera-scan'));
  act(() =>
    mockScan?.({ data: 'rtsp://admin:Venue%232026@192.168.1.20:8554/Streaming/Channels/102' }),
  );
  expect(screen.getByTestId('field-password').props.value).toBe(PASSWORD);
  await act(async () => next());

  expect(mockStore.get('venue-smart-camera.192.168.1.20_8554')).toBe(
    JSON.stringify({ username: 'admin', password: PASSWORD }),
  );
  expect(save).toHaveBeenCalledWith({
    input: expect.objectContaining({
      network: {
        host: '192.168.1.20',
        port: 8554,
        path: '/Streaming/Channels/102',
        channel: null,
      },
    }),
  });
  for (const calls of [mockRequest.mock.calls, jest.mocked(logs.mobileApp.warn).mock.calls]) {
    const text = JSON.stringify(calls);
    expect(text).not.toContain(PASSWORD);
    expect(text).not.toContain('Venue%232026');
  }
});

it('forgets the sign-in when the camera is deleted', async () => {
  const key = `venue-smart-camera.${TABLE_CAMERA.network?.host}_${TABLE_CAMERA.network?.port}`;
  mockStore.set(key, JSON.stringify({ username: 'admin', password: PASSWORD }));
  mockRequest.mockImplementation(
    answerFrom(
      new Map<unknown, unknown>([
        [VenueSmartCameraDocument, { venueCameraSource: TABLE_CAMERA }],
        [DeleteVenueSmartCameraDocument, { deleteVenueCameraSource: true }],
      ]),
    ),
  );
  renderWithProviders(<CameraDetailScreen />);
  fireEvent.press(await screen.findByTestId('venue-smart-camera-more'));
  fireEvent.press(screen.getByTestId('venue-smart-camera-delete'));
  await act(async () =>
    fireEvent.press(screen.getByTestId('venue-smart-camera-delete-confirm-confirm')),
  );
  expect(mockStore.has(key)).toBe(false);
});
