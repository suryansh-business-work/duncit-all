import { fireEvent, screen } from '@testing-library/react-native';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { logs } from '@duncit/logs';

import { VenueCameraPurpose, VenueCameraStatus } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import type { DeviceSession } from '../../device/deviceSession';
import { RuntimeCameraDocument, RuntimeCamerasDocument } from '../queries';
import { RUNTIME_SCREENS } from '../routes';
import { PhoneCameraScreen } from '../screens/PhoneCameraScreen';
import { DOOR } from '../__fixtures__/camera';
import { sessionOf } from '../__fixtures__/session';

const mockRequest = jest.fn();
let mockFlags: { key: string; enabled: boolean }[] = [];
let mockDevice: DeviceSession | null = null;
const mockSession = jest.fn();

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('../../device/deviceSession.store', () => ({ useVenueDevice: () => mockDevice }));
jest.mock('../session/useCountingSession', () => ({
  useCountingSession: (...args: unknown[]) => mockSession(...args),
}));
jest.mock('react-native-vision-camera', () => ({ Camera: () => null }));
// An AI processor's Camera tab is tested in ProcessorScreen.test.tsx.
jest.mock('../processor/ProcessorScreen', () => ({ ProcessorScreen: () => null }));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: jest.fn(),
    goBack: jest.fn(),
    canGoBack: () => true,
    addListener: () => () => undefined,
  }),
}));

const CAMERA_PHONE: DeviceSession = {
  token: 'device-session-token',
  expiresAt: '2027-01-17T00:00:00.000Z',
  deviceId: 'd1',
  deviceName: 'Door phone',
  role: 'CAMERA',
  venueId: 'v1',
  venueName: 'Blue Tokai Hazratganj',
};
const SOURCES = [
  {
    id: 'c1',
    name: 'Front door',
    area: 'Entrance',
    purpose: VenueCameraPurpose.Entry,
    status: VenueCameraStatus.Online,
  },
  {
    id: 'c2',
    name: 'Window tables',
    area: '',
    purpose: VenueCameraPurpose.Tables,
    status: VenueCameraStatus.Offline,
  },
];

function serve(sources: typeof SOURCES, camera: unknown = DOOR) {
  mockRequest.mockImplementation(async (document: unknown) =>
    document === RuntimeCamerasDocument
      ? { venueCameraSources: { sources } }
      : { venueCameraSource: camera },
  );
}

beforeEach(() => {
  mockRequest.mockReset();
  mockSession.mockReset().mockReturnValue(sessionOf());
  mockFlags = [{ key: VENUE_SMART_FLAGS.PHONE_CAMERAS, enabled: true }];
  mockDevice = CAMERA_PHONE;
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('PhoneCameraScreen', () => {
  it('is the runtime stack screen', () => {
    expect(RUNTIME_SCREENS.VenueSmartPhoneCamera).toBe(PhoneCameraScreen);
  });

  it('asks an owner to pair this phone first, since counting needs the phone session', () => {
    mockDevice = null;
    renderWithProviders(<PhoneCameraScreen />);
    expect(screen.getByText('Count with this phone')).toBeTruthy();
    expect(screen.getByText('Pair this phone as a camera first')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('says it is switched off while phone cameras are off', () => {
    mockFlags = [];
    renderWithProviders(<PhoneCameraScreen />);
    expect(screen.getByTestId('venue-smart-off')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('tells a till or kitchen device that it does not count people', () => {
    mockDevice = { ...CAMERA_PHONE, role: 'REGISTER' };
    renderWithProviders(<PhoneCameraScreen />);
    expect(screen.getByText('This device does not count people')).toBeTruthy();
  });

  it('lists the cameras this phone films, then counts with the one picked and stops back to the list', async () => {
    serve(SOURCES);
    renderWithProviders(<PhoneCameraScreen />);
    const door = await screen.findByTestId('venue-smart-runtime-pick-c1');
    expect(mockRequest).toHaveBeenCalledWith(RuntimeCamerasDocument, {
      venue_id: 'v1',
      deviceSession: 'device-session-token',
    });
    expect(screen.getByText('Which camera is this phone?')).toBeTruthy();
    expect(screen.getByText('Door · Entrance')).toBeTruthy();
    expect(screen.getByText('Tables')).toBeTruthy();
    expect(screen.getByLabelText('Front door, Door')).toBeTruthy();

    fireEvent.press(door);
    const stop = await screen.findByTestId('venue-smart-runtime-stop');
    expect(mockRequest).toHaveBeenCalledWith(RuntimeCameraDocument, {
      id: 'c1',
      deviceSession: 'device-session-token',
    });
    expect(mockSession).toHaveBeenCalledWith(DOOR, 'device-session-token');
    expect(screen.getByTestId('venue-smart-runtime-in')).toHaveTextContent('3');

    fireEvent.press(stop);
    expect(await screen.findByTestId('venue-smart-runtime-pick-c2')).toBeTruthy();
  });

  it('says so when no camera was set up for this phone, and looks again on Retry', async () => {
    serve([]);
    renderWithProviders(<PhoneCameraScreen />);
    const reload = await screen.findByTestId('venue-smart-runtime-pick-reload');
    expect(screen.getByText('No camera for this phone yet')).toBeTruthy();
    serve(SOURCES);
    fireEvent.press(reload);
    expect(await screen.findByTestId('venue-smart-runtime-pick-c1')).toBeTruthy();
  });

  it('does not start a camera that has no door line yet, and goes back from there', async () => {
    serve(SOURCES, { ...DOOR, counting_line: null });
    renderWithProviders(<PhoneCameraScreen />);
    fireEvent.press(await screen.findByTestId('venue-smart-runtime-pick-c1'));
    const back = await screen.findByTestId('venue-smart-runtime-not-ready-back');
    expect(screen.getByText('This camera is not set up yet')).toBeTruthy();
    expect(mockSession).not.toHaveBeenCalled();
    fireEvent.press(back);
    expect(await screen.findByTestId('venue-smart-runtime-pick-c1')).toBeTruthy();
  });
});
