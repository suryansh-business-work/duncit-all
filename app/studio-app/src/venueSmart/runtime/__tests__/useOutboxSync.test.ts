import { act, renderHook, waitFor } from '@testing-library/react-native';
import NetInfo from '@react-native-community/netinfo';
import { logs } from '@duncit/logs';

import { VenueFootfallDirection } from '@/generated/graphql/graphql';
import { ApiError } from '@/utils/errors';

import { emptyOutbox, enqueue, type Outbox } from '../sync/outbox';
import { loadOutbox, saveOutbox } from '../sync/outboxStore';
import { SYNC_EVERY_MS, useOutboxSync } from '../sync/useOutboxSync';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('../sync/outboxStore', () => ({ loadOutbox: jest.fn(), saveOutbox: jest.fn() }));

const load = jest.mocked(loadOutbox);
const save = jest.mocked(saveOutbox);
const listen = jest.mocked(NetInfo.addEventListener);
const TOKEN = 'device-session-token';
const door = (n: number) => ({
  batchId: `c1-mj3kq0_${n}_0a1b2c3d`,
  events: [{ at: '2026-12-17T11:59:10.000Z', direction: VenueFootfallDirection.In }],
});
const offline = new ApiError('Network request failed');

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

const sentBatches = () =>
  mockRequest.mock.calls.map((call) => (call[1] as { batch_id: string }).batch_id);

let warn: jest.SpyInstance;
beforeEach(() => {
  jest.useFakeTimers();
  mockRequest.mockReset();
  load.mockReset().mockResolvedValue(emptyOutbox());
  save.mockReset().mockResolvedValue(undefined);
  listen.mockClear();
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  jest.useRealTimers();
  warn.mockRestore();
});

describe('useOutboxSync', () => {
  it('sends what a closed app left unsent before what was counted since, then clears the saved file', async () => {
    const saved = deferred<Outbox>();
    load.mockReturnValue(saved.promise);
    mockRequest.mockResolvedValue({});
    const { result } = renderHook(() => useOutboxSync('c1', TOKEN, jest.fn()));

    mockRequest.mockRejectedValueOnce(offline);
    act(() => result.current.add({ footfall: [door(2)] }));
    await waitFor(() => expect(result.current.pending).toBe(1));
    // Nothing is written over the saved queue before it was read.
    expect(save).not.toHaveBeenCalled();

    mockRequest.mockClear();
    await act(async () => saved.resolve(enqueue(emptyOutbox(), { footfall: [door(1)] })));
    await waitFor(() => expect(result.current.pending).toBe(0));
    expect(sentBatches()).toEqual([door(1).batchId, door(2).batchId]);
    expect(result.current.problem).toBeNull();
    expect(save).toHaveBeenLastCalledWith('c1', emptyOutbox());
  });

  it('keeps counts while offline, says so, and sends them on the next try', async () => {
    const onProblem = jest.fn();
    const { result } = renderHook(() => useOutboxSync('c1', TOKEN, onProblem));
    await waitFor(() => expect(load).toHaveBeenCalledWith('c1'));
    mockRequest.mockRejectedValue(offline);
    act(() => result.current.add({ footfall: [door(1)] }));
    await waitFor(() => expect(result.current.problem).toBe('offline'));
    expect(onProblem).toHaveBeenCalledWith('offline');
    expect(result.current.pending).toBe(1);
    expect(save).toHaveBeenLastCalledWith('c1', expect.objectContaining({ footfall: [door(1)] }));

    mockRequest.mockResolvedValue({});
    await act(async () => jest.advanceTimersByTime(SYNC_EVERY_MS));
    await waitFor(() => expect(result.current.pending).toBe(0));
    expect(result.current.problem).toBeNull();
  });

  it('sends as soon as the internet is back, not when it drops', async () => {
    const { result } = renderHook(() => useOutboxSync('c1', TOKEN, jest.fn()));
    await waitFor(() => expect(load).toHaveBeenCalled());
    mockRequest.mockRejectedValue(offline);
    act(() => result.current.add({ footfall: [door(1)] }));
    await waitFor(() => expect(result.current.problem).toBe('offline'));
    mockRequest.mockClear().mockResolvedValue({});

    const onChange = listen.mock.calls.at(-1)?.[0] as (state: { isConnected: boolean }) => void;
    await act(async () => onChange({ isConnected: false }));
    expect(mockRequest).not.toHaveBeenCalled();
    await act(async () => onChange({ isConnected: true }));
    await waitFor(() => expect(result.current.pending).toBe(0));
  });

  it('sends one entry at a time and nothing when the queue is empty', async () => {
    const { result } = renderHook(() => useOutboxSync('c1', TOKEN, jest.fn()));
    await waitFor(() => expect(load).toHaveBeenCalled());
    act(() => result.current.flush());
    expect(mockRequest).not.toHaveBeenCalled();

    const answer = deferred<unknown>();
    mockRequest.mockReturnValueOnce(answer.promise).mockResolvedValue({});
    act(() => result.current.add({ footfall: [door(1)] }));
    act(() => result.current.add({ footfall: [door(2)] }));
    act(() => result.current.flush());
    expect(mockRequest).toHaveBeenCalledTimes(1);
    await act(async () => answer.resolve({}));
    await waitFor(() => expect(result.current.pending).toBe(0));
    expect(sentBatches()).toEqual([door(1).batchId, door(2).batchId]);
  });

  it('counts what the server refused as dropped', async () => {
    mockRequest.mockRejectedValue(new ApiError('too old', 200, { code: 'BAD_USER_INPUT' }));
    const onProblem = jest.fn();
    const { result } = renderHook(() => useOutboxSync('c1', TOKEN, onProblem));
    await waitFor(() => expect(load).toHaveBeenCalled());
    act(() => result.current.add({ footfall: [door(1)] }));
    await waitFor(() => expect(result.current.dropped).toBe(1));
    expect(result.current.pending).toBe(0);
    expect(onProblem).not.toHaveBeenCalled();
  });

  it('adds the drops counted before the saved queue was read', async () => {
    const saved = deferred<Outbox>();
    load.mockReturnValue(saved.promise);
    mockRequest.mockRejectedValue(new ApiError('too old', 200, { code: 'BAD_USER_INPUT' }));
    const { result } = renderHook(() => useOutboxSync('c1', TOKEN, jest.fn()));
    act(() => result.current.add({ footfall: [door(1)] }));
    await waitFor(() => expect(result.current.dropped).toBe(1));
    await act(async () => saved.resolve({ ...emptyOutbox(), dropped: 2 }));
    await waitFor(() => expect(result.current.dropped).toBe(3));
  });

  it('ignores a saved queue that arrives after the screen closed, and stops trying', async () => {
    const saved = deferred<Outbox>();
    load.mockReturnValue(saved.promise);
    const unsubscribe = jest.fn();
    listen.mockReturnValueOnce(unsubscribe);
    const { unmount } = renderHook(() => useOutboxSync('c1', TOKEN, jest.fn()));
    unmount();
    expect(unsubscribe).toHaveBeenCalled();
    await act(async () => saved.resolve(enqueue(emptyOutbox(), { footfall: [door(1)] })));
    await act(async () => jest.advanceTimersByTime(SYNC_EVERY_MS * 2));
    expect(mockRequest).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });
});
