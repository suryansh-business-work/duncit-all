import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  VENUE_REQUESTS_MIN_GAP_MS,
  VENUE_REQUESTS_POLL_MS,
  VENUE_REQUEST_URGENT_MS,
  awaitingVenueRequests,
  formatCountdown,
  isVenueRequestUrgent,
  onVenueRequestsChanged,
  tickCountdown,
  venueRequestsChanged,
  watchVenueRequests,
  type PendingVenueRequest,
  type WaitingVenueRequest,
} from '../src/venue-request-toast';

const row = (slot_id: string, over: Partial<PendingVenueRequest> = {}): PendingVenueRequest => ({
  slot_id,
  venue_id: 'v1',
  venue_name: 'Sky Deck',
  pod_id: `pod-${slot_id}`,
  pod_title: 'Rooftop Jam',
  start_at: '2027-01-05T12:30:00.000Z',
  offer: { status: 'SENT' },
  ...over,
});

const watchOf = (load: () => Promise<readonly PendingVenueRequest[]>, visible = () => true) => {
  const onRows = vi.fn<(rows: WaitingVenueRequest[]) => void>();
  const onError = vi.fn();
  const watch = watchVenueRequests({ load, onRows, onError, isVisible: visible });
  const ids = () => onRows.mock.lastCall?.[0].map((r) => r.slot_id);
  return { watch, onRows, onError, ids };
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2027-01-02T00:00:00.000Z'));
});
afterEach(() => vi.useRealTimers());

describe('awaitingVenueRequests', () => {
  it('keeps offers waiting on the venue and requests from before offers, not countered ones', () => {
    const rows = [row('sent'), row('legacy', { offer: null }), row('countered', { offer: { status: 'COUNTERED' } })];
    expect(awaitingVenueRequests(rows).map((r) => r.slot_id)).toEqual(['sent', 'legacy']);
  });
});

describe('countdown words and colour', () => {
  it('reads as H:MM:SS, rounding a part second up and never below zero', () => {
    expect(formatCountdown(11 * 3_600_000 + 59 * 60_000 + 5000)).toBe('11:59:05');
    expect(formatCountdown(999)).toBe('0:00:01');
    expect(formatCountdown(-5)).toBe('0:00:00');
  });

  it('is urgent from one hour down', () => {
    expect(isVenueRequestUrgent(VENUE_REQUEST_URGENT_MS + 1)).toBe(false);
    expect(isVenueRequestUrgent(VENUE_REQUEST_URGENT_MS)).toBe(true);
  });

  it('ticks on each shown second, ends at zero and stops when told', () => {
    const ticks: number[] = [];
    tickCountdown(Date.now() + 2500, (left) => ticks.push(left));
    vi.advanceTimersByTime(10_000);
    expect(ticks).toEqual([2500, 2000, 1000, 0]);

    const onTick = vi.fn();
    const stop = tickCountdown(Date.now() + 5000, onTick);
    stop();
    vi.advanceTimersByTime(10_000);
    expect(onTick).toHaveBeenCalledTimes(1);
  });
});

describe('venueRequestsChanged', () => {
  it('tells every listener until it leaves', () => {
    const listener = vi.fn();
    const leave = onVenueRequestsChanged(listener);
    venueRequestsChanged();
    leave();
    venueRequestsChanged();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('watchVenueRequests', () => {
  it('gives the waiting requests with their deadlines, the most urgent first', async () => {
    const t = watchOf(async () => [
      row('none'),
      row('later', { auto_cancel_in_seconds: 600 }),
      row('soon', { auto_cancel_in_seconds: 60 }),
      row('gone', { auto_cancel_in_seconds: 0 }),
    ]);
    await t.watch.refresh();
    expect(t.ids()).toEqual(['soon', 'later', 'none']);
    expect(t.onRows.mock.lastCall?.[0].map((r) => r.cancels_at)).toEqual([Date.now() + 60_000, Date.now() + 600_000, null]);
    t.watch.stop();
  });

  it('drops a request the moment its time ends and reads again', async () => {
    const load = vi
      .fn<() => Promise<PendingVenueRequest[]>>()
      .mockResolvedValueOnce([row('soon', { auto_cancel_in_seconds: 5 }), row('later', { auto_cancel_in_seconds: 600 })])
      .mockResolvedValue([row('later', { auto_cancel_in_seconds: 595 })]);
    const t = watchOf(load);
    await t.watch.refresh();
    await vi.advanceTimersByTimeAsync(5000);
    expect(t.ids()).toEqual(['later']);
    expect(load).toHaveBeenCalledTimes(2);
    t.watch.stop();
  });

  it('keeps a deadline steady when a re-read only wobbles it, and moves it when it really changes', async () => {
    let seconds = 600;
    const t = watchOf(async () => [row('a', { auto_cancel_in_seconds: seconds })]);
    await t.watch.refresh();
    const first = t.onRows.mock.lastCall?.[0][0].cancels_at;
    seconds = 599;
    await t.watch.refresh();
    expect(t.onRows.mock.lastCall?.[0][0].cancels_at).toBe(first);
    seconds = 4000;
    await t.watch.refresh();
    expect(t.onRows.mock.lastCall?.[0][0].cancels_at).toBe(Date.now() + 4_000_000);
    t.watch.stop();
  });

  it('looks again later for a deadline too far off for one timer', async () => {
    const spy = vi.spyOn(globalThis, 'setTimeout');
    const t = watchOf(async () => [row('far', { auto_cancel_in_seconds: 60 * 60 * 24 * 40 })]);
    await t.watch.refresh();
    expect(spy.mock.lastCall?.[1]).toBe(2_000_000_000);
    t.watch.stop();
    spy.mockRestore();
  });

  it('reads on the interval only while visible, and on an answer', async () => {
    let visible = false;
    const load = vi.fn(async () => []);
    const t = watchOf(load, () => visible);
    await vi.advanceTimersByTimeAsync(VENUE_REQUESTS_POLL_MS);
    expect(load).not.toHaveBeenCalled();
    visible = true;
    await vi.advanceTimersByTimeAsync(VENUE_REQUESTS_POLL_MS);
    expect(load).toHaveBeenCalledTimes(1);
    venueRequestsChanged();
    await vi.advanceTimersByTimeAsync(0);
    expect(load).toHaveBeenCalledTimes(2);
    t.watch.stop();
    venueRequestsChanged();
    await t.watch.refresh();
    await vi.advanceTimersByTimeAsync(VENUE_REQUESTS_POLL_MS);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('refreshes on return only when the last read is old enough', async () => {
    const load = vi.fn(async () => []);
    const t = watchOf(load, () => false);
    await t.watch.refresh();
    await t.watch.refreshIfStale();
    expect(load).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(VENUE_REQUESTS_MIN_GAP_MS);
    await t.watch.refreshIfStale();
    expect(load).toHaveBeenCalledTimes(2);
    t.watch.stop();
  });

  it('runs one read at a time and drops the answer an answer made old', async () => {
    const answers: ((rows: PendingVenueRequest[]) => void)[] = [];
    const t = watchOf(() => new Promise<PendingVenueRequest[]>((resolve) => answers.push(resolve)));
    const first = t.watch.refresh();
    await t.watch.refresh();
    expect(answers).toHaveLength(1);
    answers[0]([row('old')]);
    await vi.advanceTimersByTimeAsync(0);
    expect(t.onRows).not.toHaveBeenCalled();
    answers[1]([row('new')]);
    await first;
    expect(t.ids()).toEqual(['new']);
    t.watch.stop();
  });

  it('reports a failed read, and stays quiet once stopped', async () => {
    const failure = new Error('offline');
    const t = watchOf(() => Promise.reject(failure));
    await t.watch.refresh();
    expect(t.onError).toHaveBeenCalledWith(failure);
    const pending = t.watch.refresh();
    t.watch.stop();
    await pending;
    expect(t.onError).toHaveBeenCalledTimes(1);

    let resolve: (rows: PendingVenueRequest[]) => void = () => undefined;
    const late = watchOf(() => new Promise<PendingVenueRequest[]>((r) => (resolve = r)));
    const read = late.watch.refresh();
    late.watch.stop();
    resolve([row('a')]);
    await read;
    expect(late.onRows).not.toHaveBeenCalled();
  });
});
