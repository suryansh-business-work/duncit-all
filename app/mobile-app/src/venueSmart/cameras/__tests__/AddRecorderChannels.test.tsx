import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { VenueCameraKind, VenueCameraPurpose } from '@/generated/graphql/graphql';
import { ApiError } from '@/utils/errors';
import { renderWithProviders } from '@/utils/test-utils';

import { VenueSmartDevicesDocument } from '../../devices/queries';
import { AddCameraScreen } from '../AddCameraScreen';
import { SaveVenueSmartCameraDocument, VenueSmartRecorderChannelsDocument } from '../queries';
import { answerFrom, PROCESSOR } from '../__fixtures__/cameras';

const mockRequest = jest.fn();
const mockReplace = jest.fn();
const mockGoBack = jest.fn();
const mockFlags = [
  VENUE_SMART_FLAGS.NETWORK_CAMERAS,
  VENUE_SMART_FLAGS.DEVICES,
  VENUE_SMART_FLAGS.TABLE_MONITORING,
].map((key) => ({ key, enabled: true }));

jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false, error: null }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), replace: mockReplace, goBack: mockGoBack }),
}));

type Sent = { input: { name: string; network: { channel: number; path: string } } };
const next = () => fireEvent.press(screen.getByTestId('venue-smart-camera-next'));
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));

/** The recorder at 192.168.1.9: what it already has, and a server that can refuse one channel. */
let taken: number[];
let refuse: number | null;
let listing: Error | null;
const save = jest.fn(({ input }: Sent) => {
  const { channel } = input.network;
  if (channel === refuse) throw new ApiError('Too many cameras', 200, { code: 'LIMIT' });
  taken.push(channel);
  return { saveVenueCameraSource: { id: `c${channel}` } };
});

async function typeChannels(channels: string) {
  renderWithProviders(<AddCameraScreen />);
  fireEvent.press(screen.getByTestId(`venue-smart-camera-kind-${VenueCameraKind.NvrChannel}`));
  next();
  fireEvent.press(screen.getByTestId(`venue-smart-camera-purpose-${VenueCameraPurpose.Tables}`));
  next();
  await screen.findByTestId('venue-smart-camera-device');
  fireEvent.changeText(screen.getByTestId('field-name'), 'Hall');
  fireEvent.press(screen.getByTestId('venue-smart-camera-device-d4'));
  fireEvent.changeText(screen.getByTestId('field-host'), '192.168.1.9');
  fireEvent.changeText(screen.getByTestId('field-channel'), channels);
}

beforeEach(() => {
  taken = [2];
  refuse = null;
  listing = null;
  save.mockClear();
  mockReplace.mockReset();
  mockGoBack.mockReset();
  mockRequest.mockReset().mockImplementation(async (doc: unknown, vars: unknown) =>
    answerFrom(
      new Map<unknown, unknown>([
        [VenueSmartDevicesDocument, { venueDevices: { management: [], local_ai: [PROCESSOR] } }],
        [SaveVenueSmartCameraDocument, save],
        [
          VenueSmartRecorderChannelsDocument,
          listing ?? {
            venueCameraSources: {
              sources: taken.map((channel) => ({
                id: `c${channel}`,
                network: { host: '192.168.1.9', channel },
              })),
            },
          },
        ],
      ]),
    )(doc, vars),
  );
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

it('asks for the recorder brand before adding several channels', async () => {
  await typeChannels('1-4');
  await act(async () => next());
  expect(screen.getByText('To add several channels, pick the recorder brand below')).toBeTruthy();
  expect(save).not.toHaveBeenCalled();
});

it('adds each channel with its own name and stream, skipping the one already there', async () => {
  await typeChannels('1-3');
  fireEvent.press(screen.getByTestId('venue-smart-camera-brand-HIKVISION'));
  await act(async () => next());
  expect(
    save.mock.calls.map(([{ input }]) => [input.name, input.network.channel, input.network.path]),
  ).toEqual([
    ['Hall 1', 1, '/Streaming/Channels/102'],
    ['Hall 3', 3, '/Streaming/Channels/302'],
  ]);
  expect(screen.getByTestId('venue-smart-channel-1')).toHaveTextContent(/Channel 1.*Added/);
  expect(screen.getByTestId('venue-smart-channel-2')).toHaveTextContent(/Already added/);
  expect(screen.queryByTestId('venue-smart-channels-retry')).toBeNull();
  expect(mockReplace).not.toHaveBeenCalled();
  await press('venue-smart-channels-done');
  expect(mockGoBack).toHaveBeenCalledTimes(1);
});

it('says why a channel was refused, and trying again adds only that one', async () => {
  refuse = 3;
  await typeChannels('3-4');
  fireEvent.press(screen.getByTestId('venue-smart-camera-brand-UNIVIEW'));
  await act(async () => next());
  expect(screen.getByTestId('venue-smart-channel-3')).toHaveTextContent(
    /Not added.*Too many cameras/,
  );
  expect(screen.getByTestId('venue-smart-channel-4')).toHaveTextContent(/Added/);
  expect(logs.mobileApp.warn).toHaveBeenCalledWith('venue-smart', 'saveChannel', { code: 'LIMIT' });

  refuse = null;
  save.mockClear();
  await press('venue-smart-channels-retry');
  expect(save.mock.calls.map(([{ input }]) => input.network.channel)).toEqual([3]);
  expect(screen.getByTestId('venue-smart-channel-3')).toHaveTextContent(/Added/);
  expect(screen.getByTestId('venue-smart-channel-4')).toHaveTextContent(/Already added/);
  expect(screen.queryByTestId('venue-smart-channels-retry')).toBeNull();
});

it('adds nothing when it cannot read which channels are there', async () => {
  listing = new Error('Network request failed');
  await typeChannels('5-6');
  fireEvent.press(screen.getByTestId('venue-smart-camera-brand-REOLINK'));
  await act(async () => next());
  expect(save).not.toHaveBeenCalled();
  expect(screen.getByTestId('venue-smart-camera-save-error')).toBeTruthy();
});
