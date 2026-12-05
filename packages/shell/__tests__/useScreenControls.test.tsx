import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useFullscreen, useWakeLock } from '../src/hooks/useScreenControls';

/**
 * Full screen and the wake lock for wall screens (the kitchen TV, the live
 * users board). Both lean on browser APIs a TV may not have, so each test sets
 * up exactly the API it needs and checks the hook behaves when it is missing
 * or refuses.
 */

const doc = document as unknown as {
  fullscreenElement: Element | null;
  fullscreenEnabled: boolean;
  exitFullscreen: () => Promise<void>;
};
const nav = navigator as unknown as { wakeLock?: { request: (type: string) => Promise<{ release: () => Promise<void> }> } };

const setVisibility = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
};

afterEach(() => {
  doc.fullscreenElement = null;
  delete nav.wakeLock;
  setVisibility('visible');
  vi.restoreAllMocks();
});

describe('useFullscreen', () => {
  it('goes full screen, then back, and follows the browser’s own changes', async () => {
    doc.fullscreenEnabled = true;
    const request = vi.fn(async () => {
      doc.fullscreenElement = document.documentElement;
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    document.documentElement.requestFullscreen = request;
    doc.exitFullscreen = vi.fn(async () => {
      doc.fullscreenElement = null;
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    const { result } = renderHook(() => useFullscreen());
    expect(result.current).toMatchObject({ on: false, supported: true });

    await act(() => result.current.toggle());
    expect(request).toHaveBeenCalledTimes(1);
    expect(result.current.on).toBe(true);

    await act(() => result.current.toggle());
    expect(doc.exitFullscreen).toHaveBeenCalledTimes(1);
    expect(result.current.on).toBe(false);
  });

  it('stays in the window when the browser refuses', async () => {
    doc.fullscreenEnabled = false;
    document.documentElement.requestFullscreen = vi.fn(() => Promise.reject(new Error('not a gesture')));
    const { result } = renderHook(() => useFullscreen());
    expect(result.current.supported).toBe(false);
    await act(() => result.current.toggle());
    expect(result.current.on).toBe(false);
  });
});

describe('useWakeLock', () => {
  it('holds the lock while visible, asks again on return, and lets go on unmount', async () => {
    const release = vi.fn(() => Promise.resolve());
    const request = vi.fn(() => Promise.resolve({ release }));
    nav.wakeLock = { request };
    const { unmount } = renderHook(() => useWakeLock());
    await waitFor(() => expect(request).toHaveBeenCalledWith('screen'));

    setVisibility('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(request).toHaveBeenCalledTimes(1);

    setVisibility('visible');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));

    unmount();
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('carries on when the lock is refused, and does nothing without the API', async () => {
    const request = vi.fn(() => Promise.reject(new Error('battery saver')));
    nav.wakeLock = { request };
    const { unmount } = renderHook(() => useWakeLock());
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    unmount();

    delete nav.wakeLock;
    expect(() => renderHook(() => useWakeLock()).unmount()).not.toThrow();
  });
});
