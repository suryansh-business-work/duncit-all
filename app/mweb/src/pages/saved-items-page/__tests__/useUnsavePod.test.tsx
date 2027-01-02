import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useUnsavePod } from '../useUnsavePod';

const toggle = vi.fn();
vi.mock('@apollo/client/react', () => ({ useMutation: () => [toggle] }));

const answer = (saved: boolean) => ({ data: { toggleSavedPod: { saved } } });

// Braces matter: a hook's returned function is run as its teardown, and
// `mockReset()` returns the mock itself.
beforeEach(() => {
  toggle.mockReset();
});

describe('useUnsavePod', () => {
  it('toggles once and reloads the list', async () => {
    toggle.mockResolvedValue(answer(false));
    const onRemoved = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useUnsavePod(onRemoved));
    await act(() => result.current.unsave('p1'));
    expect(toggle).toHaveBeenCalledTimes(1);
    expect(toggle).toHaveBeenCalledWith({ variables: { pod_doc_id: 'p1' } });
    expect(onRemoved).toHaveBeenCalled();
    expect(result.current.busyId).toBeNull();
    expect(result.current.failed).toBe(false);
  });

  it('toggles again when the pod had already been removed elsewhere', async () => {
    toggle.mockResolvedValueOnce(answer(true)).mockResolvedValueOnce(answer(false));
    const { result } = renderHook(() => useUnsavePod(vi.fn().mockResolvedValue(undefined)));
    await act(() => result.current.unsave('p1'));
    expect(toggle).toHaveBeenCalledTimes(2);
  });

  it('reports a failure and leaves the list alone', async () => {
    toggle.mockRejectedValue(new Error('offline'));
    const onRemoved = vi.fn();
    const { result } = renderHook(() => useUnsavePod(onRemoved));
    await act(() => result.current.unsave('p1'));
    expect(result.current.failed).toBe(true);
    expect(onRemoved).not.toHaveBeenCalled();
  });
});
