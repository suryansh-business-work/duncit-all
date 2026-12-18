import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { VenueCameraKind, VenueCameraPurpose } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { VenueSmartDevicesDocument } from '../../devices/queries';
import { AddCameraScreen } from '../AddCameraScreen';
import type { LanCamera, LanCameraDiscovery } from '../lanCameraDiscovery.types';
import { answerFrom, CAMERA_PHONE, PROCESSOR } from '../__fixtures__/cameras';

const mockRequest = jest.fn();
const mockFound = jest.fn<Promise<LanCamera[]>, []>();
const mockCheck = jest.fn();
let mockFlags: { key: string; enabled: boolean }[] = [];

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false, error: null }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), replace: jest.fn(), goBack: jest.fn() }),
}));

/** A phone that can search and check (Venue Studio's runtime), answering from mockFound and mockCheck. */
jest.mock('@/venueSmart/cameras/useLanCameraDiscovery', () => {
  const { useState } = jest.requireActual<typeof import('react')>('react');
  return {
    useLanCameraDiscovery: function useLanCameraDiscovery(): LanCameraDiscovery {
      const [cameras, setCameras] = useState<readonly LanCamera[]>([]);
      const [searching, setSearching] = useState(false);
      const search = async () => {
        setSearching(true);
        setCameras(await mockFound());
        setSearching(false);
      };
      return { supported: true, searching, cameras, search, checkStream: mockCheck };
    },
  };
});
// A phone that keeps sign-ins (Venue Studio): its username and password fields.
jest.mock('@/venueSmart/cameras/cameraSignIn', () => {
  const { FormTextField } = jest.requireActual('@/components/FormTextField');
  return {
    ...jest.requireActual('@/venueSmart/cameras/cameraSignIn'),
    CameraSignInFields: ({ control }: { control: unknown }) => (
      <>
        <FormTextField control={control} name="username" label="Camera username" />
        <FormTextField control={control} name="password" label="Camera password" secureTextEntry />
      </>
    ),
  };
});

const DOOR_CAM: LanCamera = {
  name: 'Front Door',
  host: '192.168.1.64',
  port: 554,
  path: '/Streaming/101',
  channel: null,
};
const RECORDER: LanCamera = {
  name: 'Hall NVR',
  host: '192.168.1.70',
  port: 8554,
  path: '',
  channel: 1,
};
const DEVICES = { venueDevices: { management: [], local_ai: [CAMERA_PHONE, PROCESSOR] } };
const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));
const field = (name: string) => screen.getByTestId(`field-${name}`);

async function openDetails(kind: VenueCameraKind, purpose: VenueCameraPurpose) {
  renderWithProviders(<AddCameraScreen />);
  fireEvent.press(screen.getByTestId(`venue-smart-camera-kind-${kind}`));
  fireEvent.press(screen.getByTestId('venue-smart-camera-next'));
  fireEvent.press(screen.getByTestId(`venue-smart-camera-purpose-${purpose}`));
  fireEvent.press(screen.getByTestId('venue-smart-camera-next'));
  await screen.findByTestId('venue-smart-camera-device');
}
const find = () => act(async () => fireEvent.press(screen.getByTestId('venue-smart-camera-find')));
const tap = (host: string) =>
  act(async () => fireEvent.press(screen.getByTestId(`venue-smart-camera-found-${host}`)));
const check = () =>
  act(async () => fireEvent.press(screen.getByTestId('venue-smart-camera-check-stream')));

beforeEach(() => {
  mockRequest
    .mockReset()
    .mockImplementation(answerFrom(new Map([[VenueSmartDevicesDocument, DEVICES]])));
  mockFound.mockReset();
  mockCheck.mockReset();
  mockFlags = on(
    VENUE_SMART_FLAGS.NETWORK_CAMERAS,
    VENUE_SMART_FLAGS.DEVICES,
    VENUE_SMART_FLAGS.FOOTFALL,
    VENUE_SMART_FLAGS.TABLE_MONITORING,
  );
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('Find cameras on this Wi-Fi', () => {
  it('lists what answered and fills the address of the camera tapped', async () => {
    mockFound.mockResolvedValue([DOOR_CAM, RECORDER]);
    await openDetails(VenueCameraKind.NvrChannel, VenueCameraPurpose.Tables);
    expect(screen.queryByTestId('venue-smart-camera-search')).toBeNull();
    expect(screen.queryByTestId('venue-smart-camera-found')).toBeNull();
    await find();
    const found = screen.getByTestId('venue-smart-camera-found');
    expect(within(found).getByText('Front Door')).toBeTruthy();
    expect(within(found).getByText('192.168.1.70')).toBeTruthy();

    await tap('192.168.1.70');
    expect(field('host').props.value).toBe('192.168.1.70');
    expect(field('port').props.value).toBe('8554');
    expect(field('channel').props.value).toBe('1');
    expect(field('path').props.value).toBe('');
    expect(screen.getByTestId('venue-smart-camera-found-192.168.1.70')).toHaveProp(
      'aria-checked',
      true,
    );

    await tap('192.168.1.64');
    expect(field('host').props.value).toBe('192.168.1.64');
    expect(field('port').props.value).toBe('554');
    expect(field('path').props.value).toBe('/Streaming/101');
    expect(field('channel').props.value).toBe('1');
  });

  it('guesses the light stream of a maker it knows when the camera gives no address', async () => {
    mockFound.mockResolvedValue([{ ...DOOR_CAM, name: 'HIKVISION DS-2CD', path: '' }]);
    await openDetails(VenueCameraKind.Ip, VenueCameraPurpose.Entry);
    await find();
    await tap(DOOR_CAM.host);
    expect(field('path').props.value).toBe('/Streaming/Channels/102');
    expect(screen.getByTestId('venue-smart-camera-brand-HIKVISION').props['aria-checked']).toBe(
      true,
    );
  });

  it('leaves the channel alone for a single camera, even when a recorder is picked', async () => {
    mockFound.mockResolvedValue([RECORDER]);
    await openDetails(VenueCameraKind.Ip, VenueCameraPurpose.Entry);
    await find();
    await tap('192.168.1.70');
    expect(field('host').props.value).toBe('192.168.1.70');
    expect(screen.queryByTestId('field-channel')).toBeNull();
  });

  it('says so when no camera answered, and lets the address be typed', async () => {
    mockFound.mockResolvedValue([]);
    await openDetails(VenueCameraKind.Ip, VenueCameraPurpose.Entry);
    expect(screen.queryByTestId('venue-smart-camera-found-none')).toBeNull();
    await find();
    expect(screen.getByTestId('venue-smart-camera-found-none')).toHaveTextContent(
      /No camera answered/,
    );
    expect(screen.queryByTestId('venue-smart-camera-found')).toBeNull();
  });
});

describe('Check the stream', () => {
  it('checks only a venue-network address, on the usual port when none is typed', async () => {
    mockCheck.mockResolvedValue('OK');
    await openDetails(VenueCameraKind.Ip, VenueCameraPurpose.Entry);
    expect(screen.getByTestId('venue-smart-camera-check-stream')).toBeDisabled();
    fireEvent.changeText(field('host'), '203.0.113.5');
    expect(screen.getByTestId('venue-smart-camera-check-stream')).toBeDisabled();
    fireEvent.changeText(field('host'), ' 192.168.1.20 ');
    fireEvent.changeText(field('path'), ' /live ');
    await check();
    expect(mockCheck).toHaveBeenCalledWith(
      { host: '192.168.1.20', port: 554, path: '/live' },
      null,
    );
    expect(screen.getByTestId('venue-smart-camera-stream-result')).toHaveTextContent(
      /The stream answered\. The address and sign-in work\./,
    );
    fireEvent.changeText(field('path'), '/live2');
    expect(screen.queryByTestId('venue-smart-camera-stream-result')).toBeNull();
  });

  it('signs in with what was typed and says when the stream did not answer', async () => {
    mockCheck.mockResolvedValueOnce('UNREACHABLE').mockResolvedValueOnce('UNSUPPORTED');
    await openDetails(VenueCameraKind.Ip, VenueCameraPurpose.Entry);
    fireEvent.changeText(field('host'), '192.168.1.20');
    fireEvent.changeText(field('port'), '8554');
    fireEvent.changeText(field('username'), ' admin ');
    fireEvent.changeText(field('password'), 'Venue#2026');
    await check();
    expect(mockCheck).toHaveBeenCalledWith(
      { host: '192.168.1.20', port: 8554, path: '' },
      { username: 'admin', password: 'Venue#2026' },
    );
    expect(screen.getByTestId('venue-smart-camera-stream-result')).toHaveTextContent(
      /did not answer/,
    );
    await check();
    expect(screen.getByTestId('venue-smart-camera-stream-result')).toHaveTextContent(
      /cannot check streams/,
    );
  });
});
