import { fireEvent, screen, within } from '@testing-library/react-native';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { logs } from '@duncit/logs';

import { VenueCameraPurpose, VenueCameraStatus } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import type { DeviceSession } from '../../device/deviceSession';
import { RuntimeCameraDocument, RuntimeCamerasDocument } from '../queries';
import { RUNTIME_SCREENS } from '../routes';
import { PhoneCameraScreen } from '../screens/PhoneCameraScreen';
import { DOOR, DOOR_LINE } from '../__fixtures__/camera';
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
    last_heartbeat_at: '2026-12-17T08:00:00.000Z',
    counting_line: { in_side: DOOR_LINE.in_side },
    table_zones: [],
  },
  {
    id: 'c2',
    name: 'Window tables',
    area: '',
    purpose: VenueCameraPurpose.Tables,
    status: VenueCameraStatus.Offline,
    last_heartbeat_at: null,
    counting_line: null,
    table_zones: [],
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
    expect(screen.UNSAFE_getByProps({ name: 'videocam-off' })).toBeTruthy();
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
    // Each camera leads with its glyph on a round ground.
    expect(screen.UNSAFE_getAllByProps({ name: 'videocam', size: 20 }).length).toBeGreaterThan(0);
    expect(
      within(screen.getByTestId('venue-smart-runtime-pick-c1-status')).getByText('Online'),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId('venue-smart-runtime-pick-c2-status')).getByText(
        'Not counting yet',
      ),
    ).toBeTruthy();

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

  it('starts by itself when this phone is one camera, but waits for a tap after Stop', async () => {
    serve(SOURCES.slice(0, 1));
    renderWithProviders(<PhoneCameraScreen />);
    fireEvent.press(await screen.findByTestId('venue-smart-runtime-stop'));
    const door = await screen.findByTestId('venue-smart-runtime-pick-c1');
    expect(screen.queryByTestId('venue-smart-runtime-stop')).toBeNull();
    fireEvent.press(door);
    expect(await screen.findByTestId('venue-smart-runtime-stop')).toBeTruthy();
  });

  it('starts a camera that has no door line yet, so it can be watched and set up from the owner’s phone', async () => {
    const unset = { ...DOOR, counting_line: null };
    serve(SOURCES.slice(0, 1), unset);
    mockSession.mockReturnValue(sessionOf({ status: 'notSetUp' }));
    renderWithProviders(<PhoneCameraScreen />);
    expect(await screen.findByTestId('venue-smart-runtime-preview')).toBeTruthy();
    expect(screen.getByText('This camera is not set up yet')).toBeTruthy();
    expect(mockSession).toHaveBeenCalledWith(unset, 'device-session-token');
  });
});
