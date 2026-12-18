import { act, renderHook, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { ApiError } from '@/utils/errors';

import { useVenueSmartLoad } from '../useVenueSmartLoad';

beforeEach(() => {
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('useVenueSmartLoad', () => {
  it('asks nothing while it has no fetcher, even on a retry', async () => {
    const { result } = renderHook(() => useVenueSmartLoad<number>(null, 'loadNothing'));
    expect(result.current.loading).toBe(false);
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.retrying).toBe(false));
    expect(result.current).toMatchObject({ data: null, failed: false, off: false });
  });

  it('keeps the data, then a fresher copy put in place', async () => {
    const { result } = renderHook(() => useVenueSmartLoad(() => Promise.resolve(3), 'loadNumber'));
    await waitFor(() => expect(result.current.data).toBe(3));
    act(() => result.current.setData(4));
    expect(result.current.data).toBe(4);
  });

  it('reads a switched-off feature as off without logging it, and any other failure as failed with its code', async () => {
    const off = renderHook(() =>
      useVenueSmartLoad(
        () => Promise.reject(new ApiError('off', 200, { code: 'FEATURE_DISABLED' })),
        'loadOff',
      ),
    );
    await waitFor(() => expect(off.result.current.off).toBe(true));
    expect(off.result.current.failed).toBe(false);
    expect(logs.mobileApp.warn).not.toHaveBeenCalled();
    const failed = renderHook(() =>
      useVenueSmartLoad(
        () => Promise.reject(new ApiError('Not allowed', 200, { code: 'FORBIDDEN' })),
        'loadFailed',
      ),
    );
    await waitFor(() => expect(failed.result.current.failed).toBe(true));
    expect(logs.mobileApp.warn).toHaveBeenCalledWith('venue-smart', 'loadFailed', {
      code: 'FORBIDDEN',
      message: 'Not allowed',
    });
  });
});
