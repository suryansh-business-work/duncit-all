import { AccessibilityInfo } from 'react-native';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { useReduceMotion } from '../useReduceMotion';

/** Whether an animation may move: the phone's "reduce motion" setting, read once. */

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
};

afterEach(() => jest.restoreAllMocks());

describe('useReduceMotion', () => {
  it('stays still until the setting is read, then follows it', async () => {
    const setting = deferred<boolean>();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(setting.promise);
    const { result } = renderHook(() => useReduceMotion('test/scope'));
    expect(result.current).toBe(true);
    await act(async () => setting.resolve(false));
    expect(result.current).toBe(false);
  });

  it('stays still and says why when the setting cannot be read', async () => {
    const warn = jest.spyOn(logs.crmApp, 'warn').mockImplementation(() => undefined);
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockRejectedValue(new Error('no a11y'));
    const { result } = renderHook(() => useReduceMotion('test/scope'));
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith('test/scope', 'reduceMotion', { error: expect.any(Error) }),
    );
    expect(result.current).toBe(true);
  });

  it('ignores an answer that comes after the screen is gone', async () => {
    const setting = deferred<boolean>();
    const failing = deferred<boolean>();
    const read = jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockReturnValue(setting.promise);
    const warn = jest.spyOn(logs.crmApp, 'warn').mockImplementation(() => undefined);
    const error = jest.spyOn(console, 'error');

    const first = renderHook(() => useReduceMotion('test/scope'));
    first.unmount();
    await act(async () => setting.resolve(false));
    expect(first.result.current).toBe(true);

    read.mockReturnValue(failing.promise);
    const second = renderHook(() => useReduceMotion('test/scope'));
    second.unmount();
    await act(async () => failing.reject(new Error('gone')));
    // The failure is still reported; nothing is set on a screen that is gone.
    expect(warn).toHaveBeenCalledTimes(1);
    expect(second.result.current).toBe(true);
    expect(error).not.toHaveBeenCalled();
  });
});
