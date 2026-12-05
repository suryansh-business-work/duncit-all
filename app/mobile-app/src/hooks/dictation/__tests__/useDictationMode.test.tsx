import { act, renderHook, waitFor } from '@testing-library/react-native';
import { DICTATION_MODE_STORAGE_KEY } from '@duncit/utils';

import { useDictationMode } from '@/hooks/dictation/useDictationMode';
import { getItem, setItem } from '@/services/secure-storage';

/** The mic's mode on a phone: read from the secure store, saved there, and still usable when the store fails. */

jest.mock('@/services/secure-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));

beforeEach(() => {
  jest.mocked(getItem).mockReset().mockResolvedValue(null);
  jest.mocked(setItem).mockReset().mockResolvedValue(undefined);
});

describe('useDictationMode', () => {
  it('starts on Live, then on the saved choice', async () => {
    jest.mocked(getItem).mockResolvedValue('LIVE_ACCURATE');
    const { result } = renderHook(() => useDictationMode());
    expect(result.current[0]).toBe('LIVE');
    await waitFor(() => expect(result.current[0]).toBe('LIVE_ACCURATE'));
    expect(getItem).toHaveBeenCalledWith(DICTATION_MODE_STORAGE_KEY);
  });

  it('saves a new choice', async () => {
    const { result } = renderHook(() => useDictationMode());
    await waitFor(() => expect(getItem).toHaveBeenCalled());
    act(() => result.current[1]('LIVE_ACCURATE'));
    expect(result.current[0]).toBe('LIVE_ACCURATE');
    expect(setItem).toHaveBeenCalledWith(DICTATION_MODE_STORAGE_KEY, 'LIVE_ACCURATE');
  });

  it('keeps working when the store cannot be read or written', async () => {
    jest.mocked(getItem).mockRejectedValue(new Error('locked'));
    jest.mocked(setItem).mockRejectedValue(new Error('locked'));
    const { result } = renderHook(() => useDictationMode());
    await waitFor(() => expect(getItem).toHaveBeenCalled());
    act(() => result.current[1]('LIVE_ACCURATE'));
    expect(result.current[0]).toBe('LIVE_ACCURATE');
    await waitFor(() => expect(setItem).toHaveBeenCalled());
  });

  it('keeps a choice made before the saved one was read', async () => {
    let answer: (raw: string) => void = () => undefined;
    jest.mocked(getItem).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { result } = renderHook(() => useDictationMode());
    act(() => result.current[1]('LIVE_ACCURATE'));
    await act(async () => answer('LIVE'));
    expect(result.current[0]).toBe('LIVE_ACCURATE');
  });

  it('does not change once the screen is gone', async () => {
    let answer: (raw: string) => void = () => undefined;
    jest.mocked(getItem).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { result, unmount } = renderHook(() => useDictationMode());
    unmount();
    await act(async () => answer('LIVE_ACCURATE'));
    expect(result.current[0]).toBe('LIVE');
  });
});
