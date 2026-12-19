import { fireEvent, screen } from '@testing-library/react-native';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { logs } from '@duncit/logs';

import { renderWithProviders } from '@/utils/test-utils';

import type { DeviceSession } from '../../device/deviceSession';
import type { StoredCredentials } from '../network/useCameraCredentials';
import { ProcessorScreen } from '../processor/ProcessorScreen';
import { RuntimeNetworkCamerasDocument } from '../queries';
import { PhoneCameraScreen } from '../screens/PhoneCameraScreen';
import {
  NETWORK_DOOR,
  NETWORK_NO_ADDRESS,
  NETWORK_TABLES,
  NETWORK_UNSET,
  networkCounting,
} from '../__fixtures__/networkCamera';
import { fakeRtspFrames, type FakeRtspFrames } from '../__fixtures__/rtspFrames';

const mockRequest = jest.fn();
const mockNavigate = jest.fn();
const mockCounting = jest.fn();
let mockFlags: { key: string; enabled: boolean }[] = [];
let mockFrames: FakeRtspFrames | null = null;
type Detector = { status: 'loading' | 'ready' | 'failed'; model: unknown; reload: () => void };
const mockReload = jest.fn();
let mockDetector: Detector = { status: 'ready', model: {}, reload: mockReload };
const mockLive = jest.fn();
let mockStored: Record<string, StoredCredentials> = {};
let mockDevice: DeviceSession | null = null;
const mockPump = { add: jest.fn(), remove: jest.fn(), tick: jest.fn() };

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('../../../../modules/venue-rtsp-frames', () => ({
  rtspFramesOnThisPhone: () => mockFrames,
}));
jest.mock('../model/useDetector', () => ({ useDetectorModel: () => mockDetector }));
jest.mock('../network/useFramePump', () => ({ useFramePump: () => mockPump }));
jest.mock('../../live/useLivePublisher', () => ({
  ...jest.requireActual<object>('../../live/useLivePublisher'),
  useLivePublisher: (...args: unknown[]) => mockLive(...args),
}));
jest.mock('../network/useCameraCredentials', () => ({
  useCameraCredentials: (host: string) => mockStored[host] ?? { loaded: false, credentials: null },
}));
jest.mock('../network/useNetworkCounting', () => ({
  useNetworkCounting: (...args: unknown[]) => mockCounting(...args),
}));
jest.mock('../../device/deviceSession.store', () => ({ useVenueDevice: () => mockDevice }));
// The phone-camera path is tested in PhoneCameraScreen.test.tsx; here it only routes.
jest.mock('../session/useCountingSession', () => ({ useCountingSession: jest.fn() }));
jest.mock('react-native-vision-camera', () => ({ Camera: () => null }));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

const PROCESSOR: DeviceSession = {
  token: 'device-session-token',
  expiresAt: '2027-01-17T00:00:00.000Z',
  deviceId: 'd9',
  deviceName: 'Back office tablet',
  role: 'PROCESSOR',
  venueId: 'v1',
  venueName: 'Blue Tokai Hazratganj',
};
const SIGN_IN = { username: 'admin', password: 'cam-secret' };
const ALL_ON = [
  VENUE_SMART_FLAGS.NETWORK_CAMERAS,
  VENUE_SMART_FLAGS.FOOTFALL,
  VENUE_SMART_FLAGS.TABLE_MONITORING,
];

const flags = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));
const serve = (sources: unknown[]) =>
  mockRequest.mockResolvedValue({ venueCameraSources: { sources } });
const show = () => renderWithProviders(<ProcessorScreen device={PROCESSOR} />);

beforeEach(() => {
  mockRequest.mockReset();
  mockNavigate.mockReset();
  mockCounting.mockReset().mockReturnValue(networkCounting());
  mockFlags = flags(...ALL_ON);
  mockFrames = fakeRtspFrames();
  mockReload.mockReset();
  mockLive.mockReset().mockReturnValue({ publisher: null, link: 'server' });
  mockDetector = { status: 'ready', model: { runSync: jest.fn() }, reload: mockReload };
  mockStored = {
    [NETWORK_DOOR.network.host]: { loaded: true, credentials: SIGN_IN },
    [NETWORK_TABLES.network.host]: { loaded: true, credentials: SIGN_IN },
  };
  mockDevice = PROCESSOR;
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('ProcessorScreen', () => {
  it.each([
    ['network cameras are off', flags(VENUE_SMART_FLAGS.FOOTFALL)],
    ['neither door nor table counting is on', flags(VENUE_SMART_FLAGS.NETWORK_CAMERAS)],
  ])('says it is switched off while %s', (_why, on) => {
    mockFlags = on;
    show();
    expect(screen.getByText('CCTV cameras')).toBeTruthy();
    expect(screen.getByTestId('venue-smart-off')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('tells an iPhone that CCTV counting needs an Android processor phone', () => {
    mockFrames = null;
    show();
    expect(screen.getByText('CCTV counting needs an Android processor phone')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('waits for the counting model, and says so when it will not load', () => {
    mockDetector = { status: 'loading', model: undefined, reload: mockReload };
    const { unmount } = show();
    expect(screen.getByTestId('venue-smart-processor-model-loading')).toBeTruthy();
    expect(screen.getByText('Getting the counting model ready')).toBeTruthy();
    unmount();
    mockDetector = { status: 'failed', model: undefined, reload: mockReload };
    show();
    expect(screen.getByText('Counting could not start on this phone')).toBeTruthy();
    fireEvent.press(screen.getByTestId('venue-smart-processor-model-retry'));
    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  it('lists the CCTV cameras this processor runs whose counting is on', async () => {
    serve([NETWORK_DOOR, NETWORK_TABLES, NETWORK_NO_ADDRESS]);
    mockFlags = flags(VENUE_SMART_FLAGS.NETWORK_CAMERAS, VENUE_SMART_FLAGS.FOOTFALL);
    show();
    expect(await screen.findByText('Door CCTV')).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith(RuntimeNetworkCamerasDocument, {
      venue_id: 'v1',
      deviceSession: 'device-session-token',
    });
    expect(screen.getByText('Door · Entrance')).toBeTruthy();
    // The tables camera waits for table counting; the one with no address cannot be opened.
    expect(screen.queryByText('Window CCTV')).toBeNull();
    expect(screen.queryByTestId('venue-smart-processor-camera-n4')).toBeNull();
    expect(screen.getByTestId('venue-smart-processor-max')).toHaveTextContent(
      'This phone counts up to 4 cameras at once.',
    );
  });

  it('says so when no CCTV camera is set up for this phone, and looks again on Retry', async () => {
    serve([]);
    show();
    const reload = await screen.findByTestId('venue-smart-processor-reload');
    expect(screen.getByText('No CCTV cameras for this phone yet')).toBeTruthy();
    serve([NETWORK_DOOR]);
    fireEvent.press(reload);
    expect(await screen.findByText('Door CCTV')).toBeTruthy();
  });

  it('shows what a camera still needs: its line, a look at the secure store, its password', async () => {
    serve([NETWORK_UNSET, NETWORK_DOOR, NETWORK_TABLES]);
    mockStored = { [NETWORK_TABLES.network.host]: { loaded: true, credentials: null } };
    show();
    expect(
      await screen.findByTestId('venue-smart-processor-camera-n3-not-ready'),
    ).toHaveTextContent('Draw this camera’s door line or table boxes in Cameras first.');
    expect(screen.getByText('Door')).toBeTruthy();
    expect(screen.getByTestId('venue-smart-processor-camera-n1-checking')).toBeTruthy();
    expect(screen.getByText('Add the camera’s password on this device')).toBeTruthy();
    fireEvent.press(screen.getByTestId('venue-smart-processor-camera-n2-add-password'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueSmartCamera', { id: 'n2' });
    expect(mockCounting).not.toHaveBeenCalled();
  });

  it('starts a camera on this phone, counts with it, and stops it back to the list', async () => {
    serve([NETWORK_DOOR]);
    show();
    expect(await screen.findByText('Not counting')).toBeTruthy();
    // Nothing runs, so there is nothing to watch and no connection for it.
    expect(mockLive).toHaveBeenLastCalledWith('device-session-token', false);
    expect(screen.queryByTestId('venue-smart-runtime-link')).toBeNull();
    fireEvent.press(screen.getByTestId('venue-smart-processor-camera-n1-start'));
    expect(mockCounting).toHaveBeenCalledWith(
      NETWORK_DOOR,
      'device-session-token',
      SIGN_IN,
      mockFrames,
      mockPump,
    );
    expect(screen.getByTestId('venue-smart-processor-camera-n1-status')).toHaveTextContent(
      'Counting',
    );
    expect(screen.getByTestId('venue-smart-runtime-in')).toHaveTextContent('7');
    expect(mockLive).toHaveBeenLastCalledWith('device-session-token', true);
    expect(screen.getByTestId('venue-smart-runtime-link')).toHaveTextContent(
      'Live view ready over the internet',
    );
    fireEvent.press(screen.getByTestId('venue-smart-processor-camera-n1-stop'));
    expect(screen.getByTestId('venue-smart-processor-camera-n1-start')).toBeTruthy();
  });

  it('starts no more cameras than this phone can decode at once', async () => {
    mockFrames = fakeRtspFrames(1);
    serve([NETWORK_DOOR, NETWORK_TABLES]);
    show();
    fireEvent.press(await screen.findByTestId('venue-smart-processor-camera-n1-start'));
    expect(screen.getByTestId('venue-smart-processor-camera-n2-start')).toBeDisabled();
  });

  it('is the Camera tab of a device paired as an AI processor', async () => {
    serve([NETWORK_DOOR]);
    renderWithProviders(<PhoneCameraScreen />);
    expect(await screen.findByText('Door CCTV')).toBeTruthy();
    expect(screen.getByTestId('venue-smart-processor')).toBeTruthy();
  });
});
