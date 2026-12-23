import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useLearningVideo } from './useLearningVideo';

describe('useLearningVideo before its <video> is on the page', () => {
  it('does nothing, and keeps nothing, for a control pressed before the element exists', () => {
    const onPlay = vi.fn();
    const { result, rerender } = renderHook(({ rate }) => useLearningVideo({ rate, onPlay, onTime: vi.fn(), onEnded: vi.fn() }), {
      initialProps: { rate: 1 },
    });

    act(() => {
      result.current.toggle();
      result.current.seek(30);
      result.current.keepPlace();
    });
    rerender({ rate: 1.5 });

    expect(result.current.ref.current).toBeNull();
    expect(result.current.position).toBe(0);
    expect(result.current.playing).toBe(false);
    expect(onPlay).not.toHaveBeenCalled();
  });
});
