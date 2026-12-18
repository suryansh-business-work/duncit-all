import { act, renderHook, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { ApiError } from '@/utils/errors';

import { VenueSmartOrdersBoardDocument } from '../queries';
import { BOARD_POLL_MS, useOrdersBoard } from '../useOrdersBoard';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/components/PullToRefresh', () => ({ useRefreshRegistration: () => undefined }));
let mockFocused = true;
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => mockFocused }));

const board = (ids: string[]) => ({ venueOrdersBoard: { cards: ids.map((id) => ({ id })) } });
const boardCalls = () =>
  mockRequest.mock.calls.filter(([doc]) => doc === VenueSmartOrdersBoardDocument);

let mockWarn: jest.SpyInstance;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockWarn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  mockFocused = true;
  mockRequest.mockResolvedValue(board(['k1']));
});

afterEach(() => {
  jest.useRealTimers();
});

/** Lets the answered requests land without moving the fake clock. */
const settle = () =>
  act(async () => {
    for (let round = 0; round < 5; round += 1) await Promise.resolve();
  });

const mount = async () => {
  const hook = renderHook(() => useOrdersBoard('v1'));
  await settle();
  expect(hook.result.current.cards).not.toBeNull();
  return hook;
};

const tick = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
    await Promise.resolve();
  });

describe('useOrdersBoard', () => {
  it('reads the picked venue board as the owner, with no device session', async () => {
    const { result } = await mount();
    expect(result.current.cards).toEqual([{ id: 'k1' }]);
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartOrdersBoardDocument,
      { venue_id: 'v1', deviceSession: undefined },
      { auth: true },
    );
  });

  it('asks again every 15 seconds while the tab is open', async () => {
    const { result } = await mount();
    mockRequest.mockResolvedValue(board(['k1', 'k2']));
    await tick(BOARD_POLL_MS - 1);
    expect(boardCalls()).toHaveLength(1);
    await tick(1);
    expect(boardCalls()).toHaveLength(2);
    await settle();
    expect(result.current.cards).toHaveLength(2);
    await tick(BOARD_POLL_MS);
    expect(boardCalls()).toHaveLength(3);
  });

  it('stops asking once the tab leaves view, and asks at once on coming back', async () => {
    const { rerender } = await mount();
    mockFocused = false;
    rerender({});
    await tick(BOARD_POLL_MS * 3);
    expect(boardCalls()).toHaveLength(1);
    mockFocused = true;
    rerender({});
    await settle();
    expect(boardCalls()).toHaveLength(2);
    await tick(BOARD_POLL_MS);
    expect(boardCalls()).toHaveLength(3);
  });

  it('keeps the last board when a later read fails, says so and logs it', async () => {
    const { result } = await mount();
    mockRequest.mockRejectedValue(new ApiError('down', 500, { code: 'INTERNAL' }));
    await tick(BOARD_POLL_MS);
    await settle();
    expect(result.current.problem).toBe('failed');
    expect(result.current.cards).toEqual([{ id: 'k1' }]);
    expect(mockWarn).toHaveBeenCalledWith('venue-smart-orders', 'loadBoard', {
      code: 'INTERNAL',
      message: 'down',
    });
    mockRequest.mockResolvedValue(board(['k3']));
    await act(() => result.current.reload());
    expect(result.current.problem).toBeNull();
    expect(result.current.cards).toEqual([{ id: 'k3' }]);
  });

  it('reads FEATURE_DISABLED as switched off', async () => {
    mockRequest.mockRejectedValue(new ApiError('off', 200, { code: 'FEATURE_DISABLED' }));
    const { result } = renderHook(() => useOrdersBoard('v1'));
    await waitFor(() => expect(result.current.problem).toBe('off'));
    expect(result.current.cards).toBeNull();
  });
});
