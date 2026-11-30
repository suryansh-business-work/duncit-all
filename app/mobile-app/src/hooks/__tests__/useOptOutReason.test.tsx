/**
 * Why somebody just opted out — asked after the switch is saved, so saying why
 * is never a step in front of stopping. Twin of mWeb's useOptOutReason tests.
 */
import { act, renderHook } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { OPT_OUT_REASONS } from '@duncit/utils';

import { PreferenceOptOutReason } from '@/generated/graphql/graphql';
import { useOptOutReason } from '@/hooks/useOptOutReason';

jest.mock('@duncit/logs', () => ({
  logs: { mobileApp: { error: jest.fn(), warn: jest.fn(), info: jest.fn(), debug: jest.fn() } },
}));

beforeEach(() => jest.clearAllMocks());

describe('useOptOutReason', () => {
  it('asks nothing until an opt-out is saved, and takes the question away on an opt-in', () => {
    const { result } = renderHook(() => useOptOutReason(jest.fn()));
    expect(result.current.step).toBe('hidden');
    act(() => result.current.afterSave(true));
    expect(result.current.step).toBe('hidden');
    act(() => result.current.afterSave(false));
    expect(result.current.step).toBe('asking');
    act(() => result.current.afterSave(true));
    expect(result.current.step).toBe('hidden');
  });

  it('saves the reason that was picked, busy while it does, and thanks for it', async () => {
    let answer: () => void = () => undefined;
    const save = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          answer = resolve;
        }),
    );
    const { result } = renderHook(() => useOptOutReason(save));
    act(() => result.current.afterSave(false));

    let picking: Promise<void> = Promise.resolve();
    act(() => {
      picking = result.current.pick('PRIVACY');
    });
    expect(save).toHaveBeenCalledWith('PRIVACY');
    expect(result.current.busy).toBe(true);
    expect(result.current.step).toBe('asking');

    await act(async () => {
      answer();
      await picking;
    });
    expect(result.current.busy).toBe(false);
    expect(result.current.failed).toBe(false);
    expect(result.current.step).toBe('thanked');
  });

  it('keeps asking and says so when the reason could not be saved, then clears that on the next try', async () => {
    const error = new Error('offline');
    const save = jest.fn().mockRejectedValueOnce(error).mockResolvedValueOnce(true);
    const { result } = renderHook(() => useOptOutReason(save));
    act(() => result.current.afterSave(false));

    await act(async () => {
      await result.current.pick('OTHER');
    });
    expect(result.current.failed).toBe(true);
    expect(result.current.busy).toBe(false);
    expect(result.current.step).toBe('asking');
    expect(logs.mobileApp.error).toHaveBeenCalledWith('useOptOutReason', 'save', {
      error,
      reason: 'OTHER',
    });

    await act(async () => {
      await result.current.pick('OTHER');
    });
    expect(result.current.failed).toBe(false);
    expect(result.current.step).toBe('thanked');
  });

  it('forgets a failure when the next change is saved', async () => {
    const { result } = renderHook(() =>
      useOptOutReason(jest.fn().mockRejectedValue(new Error('offline'))),
    );
    act(() => result.current.afterSave(false));
    await act(async () => {
      await result.current.pick('TOO_MANY');
    });
    expect(result.current.failed).toBe(true);
    act(() => result.current.afterSave(false));
    expect(result.current.failed).toBe(false);
    expect(result.current.step).toBe('asking');
  });

  it('is put away by Skip, saving nothing, and asks again after the next opt-out', () => {
    const save = jest.fn();
    const { result } = renderHook(() => useOptOutReason(save));
    act(() => result.current.afterSave(false));
    act(() => result.current.skip());
    expect(result.current.step).toBe('hidden');
    expect(save).not.toHaveBeenCalled();
    act(() => result.current.afterSave(false));
    expect(result.current.step).toBe('asking');
  });
});

describe('the reasons offered', () => {
  it('are exactly the ones the API accepts', () => {
    expect(new Set<string>(OPT_OUT_REASONS)).toEqual(
      new Set<string>(Object.values(PreferenceOptOutReason)),
    );
  });
});
