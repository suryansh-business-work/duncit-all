import { act, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_LIVE_EVENT, VENUE_LIVE_LIMITS, type VenueLanHandlers } from '@duncit/utils';

import { renderWithProviders } from '@/utils/test-utils';

import { LiveStage } from '../LiveStage';
import { appInFront, io, JPEG_URI, LAN, openSocket } from '../__fixtures__/liveSocket';

/** An app that can open the camera phone over the venue's Wi-Fi, as Venue Studio does. */
const mockClose = jest.fn();
const mockConnectLan = jest.fn(
  (_cameraId: string, _target: typeof LAN, _handlers: VenueLanHandlers<string>) => mockClose,
);
const mockOpen = jest.fn();

jest.mock('@/venueSmart/live/liveConnection', () => ({ openLiveConnection: () => mockOpen() }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));

const overWifi = () => mockConnectLan.mock.calls[0]?.[2] as VenueLanHandlers<string>;

beforeEach(() => {
  jest.useFakeTimers();
  appInFront();
  mockClose.mockReset();
  mockConnectLan.mockClear();
  mockOpen
    .mockReset()
    .mockImplementation(async () => ({ socket: io('/', {}), connectLan: mockConnectLan }));
  jest.spyOn(logs.mobileApp, 'info').mockImplementation(() => undefined);
});
afterEach(() => jest.useRealTimers());

describe('The live picture where the app can use the venue’s Wi-Fi', () => {
  it('comes over the Wi-Fi and says so, with nothing asked of Duncit', async () => {
    renderWithProviders(<LiveStage cameraId="c1" name="Front door" />);
    const socket = await openSocket();
    socket.watching('c1');
    expect(mockConnectLan).toHaveBeenCalledWith('c1', LAN, expect.anything());
    expect(screen.getByTestId('venue-smart-live-status')).toHaveTextContent('Getting the picture');
    act(() => {
      overWifi().onOpen();
      overWifi().onFrame(JPEG_URI);
    });
    expect(screen.getByTestId('venue-smart-live-path')).toHaveTextContent(/Live on your Wi-Fi$/);
    expect(screen.getByTestId('venue-smart-live-picture').props.source).toEqual({ uri: JPEG_URI });
    expect(socket.asked.map(([event]) => event)).not.toContain(VENUE_LIVE_EVENT.RELAY);
  });

  it('goes on through Duncit when the camera phone does not answer on this Wi-Fi', async () => {
    renderWithProviders(<LiveStage cameraId="c1" name="Front door" />);
    const socket = await openSocket();
    socket.watching('c1');
    act(() => jest.advanceTimersByTime(VENUE_LIVE_LIMITS.lanWaitMs));
    expect(mockClose).toHaveBeenCalledTimes(1);
    socket.picture('c1');
    expect(screen.getByTestId('venue-smart-live-path')).toHaveTextContent(
      /Live over the internet$/,
    );
  });

  it('logs a connection that could not be opened, and stays on Connecting', async () => {
    const failure = new Error('no sign-in store');
    const error = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    mockOpen.mockRejectedValue(failure);
    renderWithProviders(<LiveStage cameraId="c1" name="Front door" />);
    await act(async () => undefined);
    expect(error).toHaveBeenCalledWith('fire-and-forget', 'fireAndForget', { error: failure });
    expect(screen.getByTestId('venue-smart-live-status')).toHaveTextContent('Connecting');
    error.mockRestore();
  });
});
