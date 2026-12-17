import { act, renderHook, waitFor } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { VenueCameraStatus } from '@/generated/graphql/graphql';
import { ApiError } from '@/utils/errors';

import {
  countsFrames,
  FALLBACK_LEASE_MS,
  leaseStateOf,
  MIN_RENEW_MS,
  renewDelay,
} from '../lease/lease';
import { useCounterLease } from '../lease/useCounterLease';
import {
  RuntimeCameraStatusDocument,
  RuntimeClaimCounterDocument,
  RuntimeReleaseCounterDocument,
} from '../queries';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));

const NOW = Date.parse('2026-12-17T12:00:00.000Z');
const TOKEN = 'device-session-token';
const claimed = (status: VenueCameraStatus, seconds = 120) => ({
  claimVenueCameraCounter: {
    id: 'c1',
    status,
    counter_until: new Date(Date.now() + seconds * 1000).toISOString(),
  },
});
const coded = (code: string) => new ApiError('refused', 200, { code });
const offline = new ApiError('Network request failed');

const claimAnswers = jest.fn();
const callsOf = (document: unknown) =>
  mockRequest.mock.calls.filter((call) => call[0] === document);
const statuses = () =>
  callsOf(RuntimeCameraStatusDocument).map((call) => (call[1] as { status: string }).status);

let warn: jest.SpyInstance;
beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  claimAnswers.mockReset();
  mockRequest
    .mockReset()
    .mockImplementation((document: unknown) =>
      document === RuntimeClaimCounterDocument ? claimAnswers() : Promise.resolve({}),
    );
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  jest.useRealTimers();
  warn.mockRestore();
});

describe('lease timing and states', () => {
  it('renews at half the lease left, never sooner than 10 s nor later than 60 s', () => {
    expect(renewDelay(new Date(NOW + 30_000).toISOString(), NOW)).toBe(15_000);
    expect(renewDelay(new Date(NOW + 5_000).toISOString(), NOW)).toBe(MIN_RENEW_MS);
    expect(renewDelay(new Date(NOW + 300_000).toISOString(), NOW)).toBe(60_000);
    expect(renewDelay(null, NOW)).toBe(FALLBACK_LEASE_MS / 2);
    expect(renewDelay('not a date', NOW)).toBe(60_000);
  });

  it('counts while the lease is held or only unreachable', () => {
    expect(countsFrames('held')).toBe(true);
    expect(countsFrames('retrying')).toBe(true);
    for (const state of ['claiming', 'paused', 'lost', 'signedOut', 'off'] as const)
      expect(countsFrames(state)).toBe(false);
  });

  it('maps each send problem to where the lease stands', () => {
    expect(leaseStateOf('offline')).toBe('retrying');
    expect(leaseStateOf('failed')).toBe('retrying');
    expect(leaseStateOf('leaseLost')).toBe('lost');
    expect(leaseStateOf('refused')).toBe('lost');
    expect(leaseStateOf('paused')).toBe('paused');
    expect(leaseStateOf('signedOut')).toBe('signedOut');
    expect(leaseStateOf('off')).toBe('off');
  });
});

describe('useCounterLease', () => {
  it('claims, says the stream is online once, renews before the end and gives the counter back on stop', async () => {
    claimAnswers.mockImplementation(() => Promise.resolve(claimed(VenueCameraStatus.Online)));
    const { result, unmount } = renderHook(() => useCounterLease('c1', TOKEN, true));
    expect(result.current.lease).toBe('claiming');
    await waitFor(() => expect(result.current.lease).toBe('held'));
    expect(callsOf(RuntimeClaimCounterDocument)[0]?.[1]).toEqual({
      id: 'c1',
      deviceSession: TOKEN,
    });

    await act(async () => jest.advanceTimersByTime(59_000));
    expect(claimAnswers).toHaveBeenCalledTimes(1);
    await act(async () => jest.advanceTimersByTime(1_000));
    expect(claimAnswers).toHaveBeenCalledTimes(2);
    expect(statuses()).toEqual([VenueCameraStatus.Online]);

    unmount();
    expect(callsOf(RuntimeReleaseCounterDocument)).toHaveLength(1);
    expect(statuses()).toEqual([VenueCameraStatus.Online, VenueCameraStatus.Offline]);
  });

  it('holds a paused camera without counting and still gives it back', async () => {
    claimAnswers.mockResolvedValue(claimed(VenueCameraStatus.Paused));
    const { result, unmount } = renderHook(() => useCounterLease('c1', TOKEN, true));
    await waitFor(() => expect(result.current.lease).toBe('paused'));
    expect(statuses()).toEqual([]);
    unmount();
    expect(callsOf(RuntimeReleaseCounterDocument)).toHaveLength(1);
    expect(statuses()).toEqual([VenueCameraStatus.Offline]);
  });

  it('tries again in 10 s while the server cannot be reached', async () => {
    claimAnswers
      .mockRejectedValueOnce(offline)
      .mockResolvedValue(claimed(VenueCameraStatus.Online));
    const { result, unmount } = renderHook(() => useCounterLease('c1', TOKEN, true));
    await waitFor(() => expect(result.current.lease).toBe('retrying'));
    expect(warn).toHaveBeenCalledWith('venue-smart', 'claimCounter', { code: null });
    await act(async () => jest.advanceTimersByTime(MIN_RENEW_MS));
    await waitFor(() => expect(result.current.lease).toBe('held'));
    unmount();
  });

  it('never gives back or reports for a camera it never held', async () => {
    claimAnswers.mockRejectedValue(offline);
    const { result, unmount } = renderHook(() => useCounterLease('c1', TOKEN, true));
    await waitFor(() => expect(result.current.lease).toBe('retrying'));
    unmount();
    expect(callsOf(RuntimeReleaseCounterDocument)).toHaveLength(0);
    expect(statuses()).toEqual([]);
  });

  it('keeps the counter it held through a renewal that got no answer', async () => {
    claimAnswers
      .mockResolvedValueOnce(claimed(VenueCameraStatus.Online, 20))
      .mockRejectedValue(offline);
    const { result, unmount } = renderHook(() => useCounterLease('c1', TOKEN, true));
    await waitFor(() => expect(result.current.lease).toBe('held'));
    await act(async () => jest.advanceTimersByTime(MIN_RENEW_MS));
    await waitFor(() => expect(result.current.lease).toBe('retrying'));
    unmount();
    expect(callsOf(RuntimeReleaseCounterDocument)).toHaveLength(1);
  });

  it('stops when another phone counts this camera, and claims again on Try again', async () => {
    claimAnswers
      .mockRejectedValueOnce(coded('VENUE_CAMERA_LEASE_HELD'))
      .mockResolvedValue(claimed(VenueCameraStatus.Online));
    const { result, unmount } = renderHook(() => useCounterLease('c1', TOKEN, true));
    await waitFor(() => expect(result.current.lease).toBe('lost'));
    await act(async () => jest.advanceTimersByTime(FALLBACK_LEASE_MS));
    expect(claimAnswers).toHaveBeenCalledTimes(1);

    act(() => result.current.retry());
    await waitFor(() => expect(result.current.lease).toBe('held'));
    expect(claimAnswers).toHaveBeenCalledTimes(2);
    unmount();
  });

  it('shows a removed phone and a switched-off feature as such', async () => {
    claimAnswers
      .mockRejectedValueOnce(coded('VENUE_DEVICE_SESSION_ENDED'))
      .mockRejectedValueOnce(coded('FEATURE_DISABLED'));
    const { result } = renderHook(() => useCounterLease('c1', TOKEN, true));
    await waitFor(() => expect(result.current.lease).toBe('signedOut'));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.lease).toBe('off'));
  });

  it('claims nothing while the screen is not active', async () => {
    const { result } = renderHook(() => useCounterLease('c1', TOKEN, false));
    await act(async () => jest.advanceTimersByTime(FALLBACK_LEASE_MS));
    expect(mockRequest).not.toHaveBeenCalled();
    expect(result.current.lease).toBe('claiming');
  });

  it('gives back a claim that came back after the screen closed', async () => {
    let answer: (value: unknown) => void = () => undefined;
    claimAnswers.mockReturnValueOnce(new Promise((done) => (answer = done)));
    const { unmount } = renderHook(() => useCounterLease('c1', TOKEN, true));
    unmount();
    await act(async () => answer(claimed(VenueCameraStatus.Online)));
    expect(callsOf(RuntimeReleaseCounterDocument)).toHaveLength(1);
    expect(statuses()).toEqual([]);
  });

  it('keeps nothing from a refused claim that came back after the screen closed', async () => {
    let fail: (error: unknown) => void = () => undefined;
    claimAnswers.mockReturnValueOnce(new Promise((_, rejectWith) => (fail = rejectWith)));
    const { unmount } = renderHook(() => useCounterLease('c1', TOKEN, true));
    unmount();
    await act(async () => fail(coded('VENUE_CAMERA_LEASE_HELD')));
    expect(callsOf(RuntimeReleaseCounterDocument)).toHaveLength(0);
  });

  it('takes the lease state a count report found, but not a passing hiccup', async () => {
    claimAnswers.mockResolvedValue(claimed(VenueCameraStatus.Online));
    const { result, unmount } = renderHook(() => useCounterLease('c1', TOKEN, true));
    await waitFor(() => expect(result.current.lease).toBe('held'));
    act(() => result.current.adopt('offline'));
    expect(result.current.lease).toBe('held');
    act(() => result.current.adopt('paused'));
    expect(result.current.lease).toBe('paused');
    act(() => result.current.adopt('leaseLost'));
    expect(result.current.lease).toBe('lost');
    unmount();
    // Another phone holds it now: this one neither releases nor reports offline.
    expect(callsOf(RuntimeReleaseCounterDocument)).toHaveLength(0);
    expect(statuses()).toEqual([VenueCameraStatus.Online]);
  });
});
