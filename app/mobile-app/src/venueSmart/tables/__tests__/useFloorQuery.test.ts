import { act, renderHook, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { ApiError } from '@/utils/errors';

import { useFloorAction, useFloorQuery, useReloadOnReturn } from '../useFloorQuery';

const mockRefresh: (() => Promise<void>)[] = [];
let mockFocused = true;

jest.mock('@/components/PullToRefresh', () => ({
  useRefreshRegistration: (load: () => Promise<void>) => {
    mockRefresh.push(load);
  },
}));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => mockFocused }));

let mockWarn: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  mockWarn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  mockRefresh.length = 0;
  mockFocused = true;
});

describe('useFloorQuery', () => {
  it('loads on mount and again on pull-to-refresh', async () => {
    const fetcher = jest.fn().mockResolvedValueOnce('first').mockResolvedValue('second');
    const { result } = renderHook(() => useFloorQuery(fetcher, 'test'));
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.data).toBe('first'));
    await act(() => mockRefresh.at(-1)?.() ?? Promise.resolve());
    expect(result.current.data).toBe('second');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('loads, and a later reload clears an earlier failure', async () => {
    const fetcher = jest.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue('plan');
    const { result } = renderHook(() => useFloorQuery(fetcher, 'loadTables'));
    await waitFor(() => expect(result.current.problem).toBe('failed'));
    expect(mockWarn).toHaveBeenCalledWith('venue-smart-tables', 'loadTables', {
      error: new Error('down'),
    });
    await act(() => result.current.reload());
    expect(result.current.data).toBe('plan');
    expect(result.current.problem).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  it('says the feature is off when the server refuses with FEATURE_DISABLED', async () => {
    const fetcher = jest
      .fn()
      .mockRejectedValue(new ApiError('off', 200, { code: 'FEATURE_DISABLED' }));
    const { result } = renderHook(() => useFloorQuery(fetcher, 'loadTables'));
    await waitFor(() => expect(result.current.problem).toBe('off'));
  });
});

describe('useFloorAction', () => {
  it('answers true for a write that worked and marks it busy meanwhile', async () => {
    let finish: () => void = () => undefined;
    const action = jest.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const { result } = renderHook(() => useFloorAction('test'));
    let worked: Promise<boolean> = Promise.resolve(false);
    act(() => {
      worked = result.current.run('t1', action, 'venueSmartFloor.form.saveFailed');
    });
    expect(result.current.busy).toBe('t1');
    await act(async () => {
      finish();
      await worked;
    });
    await expect(worked).resolves.toBe(true);
    expect(result.current.busy).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("shows the server's words for a refused write and logs it", async () => {
    const { result } = renderHook(() => useFloorAction('saveTable'));
    let worked = true;
    await act(async () => {
      worked = await result.current.run(
        'save',
        () => Promise.reject(new Error('There is already a table called T1')),
        'venueSmartFloor.form.saveFailed',
      );
    });
    expect(worked).toBe(false);
    expect(result.current.error).toBe('There is already a table called T1');
    expect(mockWarn).toHaveBeenCalledWith(
      'venue-smart-tables',
      'saveTable',
      expect.objectContaining({ key: 'save' }),
    );
  });

  it('falls back to its own words when the failure has none', async () => {
    const { result } = renderHook(() => useFloorAction('saveTable'));
    await act(async () => {
      await result.current.run(
        'save',
        () => Promise.reject(new Error('')),
        'venueSmartFloor.form.saveFailed',
      );
    });
    expect(result.current.error).toBe('The table was not saved. Try again.');
  });
});

describe('useReloadOnReturn', () => {
  it('reloads when the screen comes back into view, never on the first view', () => {
    const reload = jest.fn().mockResolvedValue(undefined);
    const { rerender } = renderHook(() => useReloadOnReturn(reload));
    expect(reload).not.toHaveBeenCalled();
    mockFocused = false;
    rerender({});
    expect(reload).not.toHaveBeenCalled();
    mockFocused = true;
    rerender({});
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
