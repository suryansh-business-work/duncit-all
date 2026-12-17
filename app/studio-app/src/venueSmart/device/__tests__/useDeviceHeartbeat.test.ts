import { AppState, type AppStateStatus } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { VENUE_DEVICE_HEARTBEAT_MS } from '@duncit/utils';

import { SESSION } from '../__fixtures__/device';
import { useDeviceSessionStore } from '../deviceSession.store';
import { useDeviceHeartbeat } from '../useDeviceHeartbeat';

const mockBeat = jest.fn(async () => undefined);
jest.mock('../heartbeat', () => ({ sendHeartbeat: () => mockBeat() }));

let listener: ((state: AppStateStatus) => void) | null = null;
const remove = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  mockBeat.mockClear();
  remove.mockClear();
  listener = null;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
    listener = handler;
    return { remove };
  });
  useDeviceSessionStore.setState({ session: SESSION });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('beats once on start, then every minute', () => {
  renderHook(() => useDeviceHeartbeat());
  expect(mockBeat).toHaveBeenCalledTimes(1);
  act(() => jest.advanceTimersByTime(VENUE_DEVICE_HEARTBEAT_MS * 2));
  expect(mockBeat).toHaveBeenCalledTimes(3);
});

it('pauses in the background and beats at once back in the foreground', () => {
  renderHook(() => useDeviceHeartbeat());
  act(() => listener?.('background'));
  act(() => jest.advanceTimersByTime(VENUE_DEVICE_HEARTBEAT_MS * 3));
  expect(mockBeat).toHaveBeenCalledTimes(1);
  act(() => listener?.('background'));
  act(() => listener?.('active'));
  expect(mockBeat).toHaveBeenCalledTimes(2);
  // Already beating: another "active" starts no second timer.
  act(() => listener?.('active'));
  act(() => jest.advanceTimersByTime(VENUE_DEVICE_HEARTBEAT_MS));
  expect(mockBeat).toHaveBeenCalledTimes(3);
});

it('stops when the device is unpaired, and sends nothing while unpaired', () => {
  renderHook(() => useDeviceHeartbeat());
  act(() => useDeviceSessionStore.setState({ session: null }));
  expect(remove).toHaveBeenCalled();
  act(() => jest.advanceTimersByTime(VENUE_DEVICE_HEARTBEAT_MS * 3));
  expect(mockBeat).toHaveBeenCalledTimes(1);
});

it('does nothing on a phone that is not a venue device', () => {
  useDeviceSessionStore.setState({ session: null });
  const { unmount } = renderHook(() => useDeviceHeartbeat());
  unmount();
  expect(mockBeat).not.toHaveBeenCalled();
  expect(listener).toBeNull();
});
