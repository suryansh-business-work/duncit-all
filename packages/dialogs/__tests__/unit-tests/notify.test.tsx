import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, renderHook, screen, fireEvent, waitFor } from '@testing-library/react';
import { notify, notifyError, notifySuccess, NotifyHost, NotifyProvider, useNotify } from '../../src/notify';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('notify dispatchers', () => {
  it('dispatches a custom event with the given severity', () => {
    const spy = vi.spyOn(window, 'dispatchEvent');
    notify('hello', 'warning', 1000);
    notifyError('bad');
    notifySuccess('good');
    expect(spy).toHaveBeenCalledTimes(3);
    const detail = (spy.mock.calls[0][0] as CustomEvent).detail;
    expect(detail).toMatchObject({ message: 'hello', severity: 'warning', duration: 1000 });
  });
});

describe('NotifyHost', () => {
  it('stands a toast above the console’s taskbar', () => {
    render(<NotifyHost />);
    act(() => notify('above'));
    const snackbar = screen.getByText('above').closest('.MuiSnackbar-root') as HTMLElement;
    expect(getComputedStyle(snackbar).marginBottom).toBe('var(--duncit-footer-height, 0px)');
  });

  it('renders a dispatched message and ignores empty payloads', () => {
    render(<NotifyHost />);
    act(() => {
      window.dispatchEvent(new CustomEvent('duncit:notify', { detail: { message: '', severity: 'info' } }));
    });
    expect(screen.queryByText('shown')).toBeNull();
    act(() => notifySuccess('shown'));
    expect(screen.getByText('shown')).toBeInTheDocument();
  });

  it('keeps the message on clickaway but closes via the Alert button', async () => {
    render(<NotifyHost />);
    act(() => notify('sticky'));
    fireEvent.click(document.body); // clickaway → ignored
    expect(screen.getByText('sticky')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    // Still written while it fades out: never a close button beside no words.
    expect(screen.getByText('sticky')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('sticky')).toBeNull());
  });

  it('auto-hides after the duration elapses', () => {
    vi.useFakeTimers();
    render(<NotifyHost />);
    act(() => notify('temp', 'info', 50));
    expect(screen.getByText('temp')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(50));
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByText('temp')).toBeNull();
  });
});

describe('NotifyHost with nothing to say', () => {
  it('opens no toast for a message of spaces, or for an event carrying none', () => {
    render(<NotifyHost />);
    act(() => notify('   '));
    act(() => {
      window.dispatchEvent(new CustomEvent('duncit:notify', { detail: { severity: 'info' } }));
      window.dispatchEvent(new CustomEvent('duncit:notify'));
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('NotifyProvider', () => {
  it('renders children and hosts dispatched notifications', () => {
    render(
      <NotifyProvider>
        <div data-testid="child">hi</div>
      </NotifyProvider>
    );
    expect(screen.getByTestId('child')).toBeInTheDocument();
    act(() => notifySuccess('provider-msg'));
    expect(screen.getByText('provider-msg')).toBeInTheDocument();
  });
});

describe('useNotify', () => {
  it('returns a stable imperative API that dispatches events', () => {
    const spy = vi.spyOn(window, 'dispatchEvent');
    const { result, rerender } = renderHook(() => useNotify());
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
    result.current.notifySuccess('via-hook');
    expect(spy).toHaveBeenCalledTimes(1);
    const detail = (spy.mock.calls[0][0] as CustomEvent).detail;
    expect(detail).toMatchObject({ message: 'via-hook', severity: 'success' });
  });
});
