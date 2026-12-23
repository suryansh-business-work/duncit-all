import { act, renderHook, screen } from '@testing-library/react';
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotifyHost } from '@duncit/dialogs';
import { useRun } from '../src/run';
import { useInterval } from '../src/useInterval';

afterEach(() => vi.useRealTimers());

describe('useRun', () => {
  it('hands back the result and says it worked', async () => {
    render(<NotifyHost />);
    const { result } = renderHook(() => useRun());
    let value: number | undefined;
    await act(async () => {
      value = await result.current(async () => 42, 'Saved.');
    });
    expect(value).toBe(42);
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
  });

  it('shows the server’s words when it failed and resolves to undefined', async () => {
    render(<NotifyHost />);
    const { result } = renderHook(() => useRun());
    let value: unknown = 'unset';
    await act(async () => {
      value = await result.current(() => Promise.reject(new Error('Meeting is already live.')), 'Saved.');
    });
    expect(value).toBeUndefined();
    expect(await screen.findByText('Meeting is already live.')).toBeInTheDocument();
    expect(screen.queryByText('Saved.')).not.toBeInTheDocument();
  });

  it('stays quiet when there is no success message', async () => {
    render(<NotifyHost />);
    const { result } = renderHook(() => useRun());
    await act(async () => {
      await result.current(async () => 'ok');
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('useInterval', () => {
  it('calls the latest tick on every interval and stops when switched off', () => {
    vi.useFakeTimers();
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderHook(({ tick, ms }: { tick: () => void; ms: number | null }) => useInterval(tick, ms), { initialProps: { tick: first, ms: 1000 as number | null } });
    act(() => vi.advanceTimersByTime(2000));
    expect(first).toHaveBeenCalledTimes(2);
    rerender({ tick: second, ms: 1000 });
    act(() => vi.advanceTimersByTime(1000));
    expect(second).toHaveBeenCalledTimes(1);
    rerender({ tick: second, ms: null });
    act(() => vi.advanceTimersByTime(5000));
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).toHaveBeenCalledTimes(2);
  });
});
