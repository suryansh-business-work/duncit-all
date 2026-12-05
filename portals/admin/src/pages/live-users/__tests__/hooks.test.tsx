import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MockedProvider } from '@apollo/client/testing/react';
import { LIVE_USERS_DASHBOARD, SHARED_LIVE_USERS_DASHBOARD } from '../documents';
import { POLL_MS, SAFETY_POLL_MS, toReading, useLiveDashboard, useSharedDashboard } from '../useLiveDashboard';
import { LIVE_CHANGED, LIVE_UNWATCH, LIVE_WATCH, useLiveSignal } from '../useLiveSignal';
import { useMapsApi } from '../useMapsApi';
import { useCopyLink } from '../useCopyLink';
import { dashboardFixture } from './fixtures';

/** A socket that records what it is asked and lets the test play the server. */
const socket = vi.hoisted(() => {
  const handlers = new Map<string, (...args: unknown[]) => void>();
  return {
    handlers,
    emit: vi.fn(),
    disconnect: vi.fn(),
    io: vi.fn(),
    fire: (event: string, ...args: unknown[]) => handlers.get(event)?.(...args),
  };
});
vi.mock('socket.io-client', () => ({
  io: (...args: unknown[]) => {
    socket.io(...args);
    return { on: (event: string, fn: (...a: unknown[]) => void) => socket.handlers.set(event, fn), emit: socket.emit, disconnect: socket.disconnect };
  },
}));
const maps = vi.hoisted(() => ({ key: 'maps-key', load: vi.fn() }));
vi.mock('@duncit/location', () => ({ useGoogleMapsApiKey: () => maps.key, loadGoogleMaps: maps.load }));
const clipboard = vi.hoisted(() => ({ copy: vi.fn() }));
vi.mock('@duncit/utils', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), copyToClipboard: clipboard.copy }));

beforeEach(() => {
  socket.handlers.clear();
  socket.emit.mockReset();
  socket.io.mockReset();
  socket.disconnect.mockReset();
  localStorage.setItem('admin_token', 'staff-token');
});
afterEach(() => localStorage.clear());

/** The server answers a watch with the given acknowledgement. */
const ackWatch = (ack: unknown) => socket.emit.mockImplementation((event: string, _payload: unknown, reply?: (a: unknown) => void) => event === LIVE_WATCH && reply?.(ack));

describe('useLiveSignal', () => {
  it('watches on connect, re-reads only after a reconnect, follows the signal, and leaves on unmount', () => {
    ackWatch({ ok: true });
    const onChange = vi.fn();
    const { result, unmount } = renderHook(() => useLiveSignal(onChange));
    expect(socket.io).toHaveBeenCalledWith('http://localhost:2001', expect.objectContaining({ auth: { token: 'staff-token' } }));
    act(() => socket.fire('connect'));
    expect(result.current).toBe('LIVE');
    expect(onChange).not.toHaveBeenCalled();

    act(() => socket.fire(LIVE_CHANGED, { at: 'now' }));
    expect(onChange).toHaveBeenCalledTimes(1);

    act(() => socket.fire('disconnect'));
    expect(result.current).toBe('RECONNECTING');
    act(() => socket.fire('connect'));
    expect(result.current).toBe('LIVE');
    expect(onChange).toHaveBeenCalledTimes(2);

    unmount();
    expect(socket.emit).toHaveBeenCalledWith(LIVE_UNWATCH, {});
    expect(socket.disconnect).toHaveBeenCalled();
  });

  it('polls when the server refuses the watch', () => {
    ackWatch({ ok: false, error: 'FORBIDDEN' });
    const { result } = renderHook(() => useLiveSignal(vi.fn()));
    act(() => socket.fire('connect'));
    expect(result.current).toBe('POLLING');
  });

  it('opens no socket without a session, or when switched off', () => {
    localStorage.clear();
    expect(renderHook(() => useLiveSignal(vi.fn())).result.current).toBe('POLLING');
    localStorage.setItem('admin_token', 'staff-token');
    expect(renderHook(() => useLiveSignal(vi.fn(), false)).result.current).toBe('POLLING');
    expect(socket.io).not.toHaveBeenCalled();
  });
});

describe('toReading', () => {
  it('keeps the figures it has when a read fails, and calls that Offline', () => {
    const dashboard = dashboardFixture();
    const refetch = vi.fn(() => Promise.resolve());
    const reading = toReading({ dashboard, loading: true, error: new Error('down'), refetch }, 'LIVE');
    expect(reading).toMatchObject({ dashboard, loading: false, status: 'OFFLINE', syncedAt: dashboard.generated_at });
    reading.refresh();
    expect(refetch).toHaveBeenCalled();
    expect(toReading({ dashboard: undefined, loading: true, error: undefined, refetch }, 'POLLING')).toMatchObject({ dashboard: null, loading: true, status: 'POLLING', syncedAt: null, error: null });
  });

  it('times the safety poll longer than the plain poll', () => {
    expect(SAFETY_POLL_MS).toBeGreaterThan(POLL_MS);
  });
});

const filter = { range: 'TODAY' as const, country: null, state: null, location_id: null, platform: null };

describe('useLiveDashboard and useSharedDashboard', () => {
  it('reads the signed-in board for the filters, and re-reads on the server’s signal', async () => {
    ackWatch({ ok: true });
    const first = dashboardFixture();
    const second = dashboardFixture({ generated_at: '2026-12-05T08:00:15.000Z' });
    const request = { query: LIVE_USERS_DASHBOARD, variables: { filter } };
    const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
      <MockedProvider mocks={[{ request, result: { data: { liveUsersDashboard: first } } }, { request, result: { data: { liveUsersDashboard: second } } }]}>{children}</MockedProvider>
    );
    const { result } = renderHook(() => useLiveDashboard(filter), { wrapper });
    await waitFor(() => expect(result.current.syncedAt).toBe(first.generated_at));
    act(() => socket.fire('connect'));
    expect(result.current.status).toBe('LIVE');
    act(() => socket.fire(LIVE_CHANGED, {}));
    await waitFor(() => expect(result.current.syncedAt).toBe(second.generated_at));
  });

  it('reads a share link’s board with its pass, without a socket', async () => {
    localStorage.clear();
    const dashboard = dashboardFixture();
    const mocks = [{ request: { query: SHARED_LIVE_USERS_DASHBOARD, variables: { token: 'tok', pass: 'p', filter } }, result: { data: { sharedLiveUsersDashboard: dashboard } } }];
    const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => <MockedProvider mocks={mocks}>{children}</MockedProvider>;
    const { result } = renderHook(() => useSharedDashboard('tok', 'p', filter, false), { wrapper });
    await waitFor(() => expect(result.current.dashboard?.generated_at).toBe(dashboard.generated_at));
    expect(result.current.status).toBe('POLLING');
    expect(socket.io).not.toHaveBeenCalled();
  });
});

describe('useMapsApi', () => {
  it('loads the API for the runtime key', async () => {
    const api = { Map: vi.fn() };
    maps.key = 'maps-key';
    maps.load.mockResolvedValueOnce(api);
    const { result } = renderHook(() => useMapsApi());
    expect(result.current.kind).toBe('loading');
    await waitFor(() => expect(result.current).toEqual({ kind: 'ready', maps: api }));
    expect(maps.load).toHaveBeenCalledWith('maps-key');
  });

  it('tells a missing key from a script that failed', async () => {
    maps.key = '';
    expect(renderHook(() => useMapsApi()).result.current.kind).toBe('no-key');
    maps.key = 'maps-key';
    maps.load.mockRejectedValueOnce(new Error('MAPS_SCRIPT_FAILED'));
    const { result } = renderHook(() => useMapsApi());
    await waitFor(() => expect(result.current.kind).toBe('failed'));
  });
});

describe('useCopyLink', () => {
  function Probe() {
    const { copy, feedback } = useCopyLink();
    return (
      <>
        <button onClick={() => copy('https://duncit.com/s/abc')}>copy</button>
        {feedback}
      </>
    );
  }

  it('says the link was copied, or that it could not be', async () => {
    clipboard.copy.mockResolvedValueOnce(true);
    render(<Probe />);
    act(() => screen.getByText('copy').click());
    expect(await screen.findByTestId('live-copy-feedback')).toHaveTextContent(/copied/i);
    expect(clipboard.copy).toHaveBeenCalledWith('https://duncit.com/s/abc');

    clipboard.copy.mockResolvedValueOnce(false);
    act(() => screen.getByText('copy').click());
    await waitFor(() => expect(screen.getByTestId('live-copy-feedback')).toHaveTextContent(/could not be copied/i));
  });
});
