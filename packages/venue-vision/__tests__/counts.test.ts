import { describe, expect, it } from 'vitest';
import {
  ackBatch,
  createCountsState,
  DEFAULT_COUNTS_CONFIG,
  fnv1a,
  pauseCounting,
  recordEvents,
  recordFrame,
  resumeCounting,
  sealBatch,
  shouldSealBatch,
  streamHealth,
} from '../src/counts';
import type { CrossingEvent } from '../src/types';

const config = DEFAULT_COUNTS_CONFIG;
const T0 = 1_765_000_000_000;
const evIn = (trackId: number, at: number): CrossingEvent => ({ trackId, direction: 'in', at });
const evOut = (trackId: number, at: number): CrossingEvent => ({ trackId, direction: 'out', at });

describe('recordEvents', () => {
  it('adds up in, out and inside-now', () => {
    const state = recordEvents(createCountsState('cam-1', T0), [evIn(1, T0 + 100), evIn(2, T0 + 200), evOut(1, T0 + 900)]);
    expect(state).toMatchObject({ totalIn: 2, totalOut: 1, insideNow: 1 });
    expect(state.openEvents).toHaveLength(3);
  });

  it('never lets inside-now go below 0, and keeps counting from 0 afterwards', () => {
    let state = recordEvents(createCountsState('cam-1', T0), [evOut(1, T0 + 100), evOut(2, T0 + 200)]);
    expect(state).toMatchObject({ totalOut: 2, insideNow: 0 });
    state = recordEvents(state, [evIn(3, T0 + 300)]);
    expect(state.insideNow).toBe(1);
  });

  it('returns the same state for no events', () => {
    const state = createCountsState('cam-1', T0);
    expect(recordEvents(state, [])).toBe(state);
  });
});

describe('sealBatch / ackBatch', () => {
  const withEvents = () => recordEvents(createCountsState('venue-42:door', T0), [evIn(1, T0 + 1000), evOut(1, T0 + 5000)]);

  it('closes the window into a batch with its counts, and opens the next window', () => {
    const { state, batch } = sealBatch(withEvents(), T0 + 60_000);
    expect(batch).toMatchObject({ streamId: 'venue-42:door', seq: 1, from: T0, to: T0 + 60_000, inCount: 1, outCount: 1, gaps: [] });
    expect(batch.events).toHaveLength(2);
    expect(state).toMatchObject({ seq: 1, windowStart: T0 + 60_000, openEvents: [], openGaps: [] });
    expect(state.pending).toEqual([batch]);
    expect(state.totalIn).toBe(1);
  });

  it('gives the same content the same id, so a retried upload is recognised', () => {
    expect(sealBatch(withEvents(), T0 + 60_000).batch.id).toBe(sealBatch(withEvents(), T0 + 60_000).batch.id);
    expect(sealBatch(withEvents(), T0 + 60_000).batch.id).toMatch(/^venue-42:door:1:[0-9a-f]{8}$/);
  });

  it('gives different content a different id, even at the same sequence number', () => {
    const a = sealBatch(withEvents(), T0 + 60_000).batch.id;
    const b = sealBatch(createCountsState('venue-42:door', T0), T0 + 60_000).batch.id;
    const c = sealBatch(withEvents(), T0 + 61_000).batch.id;
    expect(new Set([a, b, c]).size).toBe(3);
  });

  it('numbers batches in order and tiles time with no holes', () => {
    const first = sealBatch(withEvents(), T0 + 60_000);
    const second = sealBatch(first.state, T0 + 120_000);
    expect(second.batch).toMatchObject({ seq: 2, from: T0 + 60_000, to: T0 + 120_000, inCount: 0, outCount: 0 });
    expect(second.state.pending.map((b) => b.seq)).toEqual([1, 2]);
  });

  it('drops an acknowledged batch from pending and ignores an unknown id', () => {
    const first = sealBatch(withEvents(), T0 + 60_000);
    const second = sealBatch(first.state, T0 + 120_000);
    const acked = ackBatch(second.state, first.batch.id);
    expect(acked.pending.map((b) => b.seq)).toEqual([2]);
    expect(ackBatch(acked, 'venue-42:door:9:00000000').pending).toHaveLength(1);
  });
});

describe('shouldSealBatch', () => {
  it('seals when the batch is full or its window has run its length', () => {
    const state = createCountsState('cam-1', T0);
    expect(shouldSealBatch(state, T0 + 59_999, config)).toBe(false);
    expect(shouldSealBatch(state, T0 + 60_000, config)).toBe(true);
    const full = recordEvents(state, Array.from({ length: 50 }, (_, i) => evIn(i, T0 + i)));
    expect(shouldSealBatch(full, T0 + 1000, config)).toBe(true);
  });
});

describe('stream gaps', () => {
  it('records a gap when frames stop for longer than gapMs, and goes into the next batch', () => {
    let state = createCountsState('cam-1', T0);
    state = recordFrame(state, T0 + 100, config).state;
    const step = recordFrame(state, T0 + 10_100, config);
    expect(step.gap).toEqual({ start: T0 + 100, end: T0 + 10_100, reason: 'stream' });
    expect(sealBatch(step.state, T0 + 60_000).batch.gaps).toEqual([step.gap]);
  });

  it('does not call a normal frame interval a gap', () => {
    const step = recordFrame(createCountsState('cam-1', T0), T0 + 3000, config);
    expect(step.gap).toBeNull();
    expect(step.state.lastFrameAt).toBe(T0 + 3000);
  });

  it('reports stale counts while frames are missing, with when the silence began', () => {
    const state = recordFrame(createCountsState('cam-1', T0), T0 + 500, config).state;
    expect(streamHealth(state, T0 + 3000, config)).toEqual({ stale: false, gapStartedAt: null });
    expect(streamHealth(state, T0 + 9000, config)).toEqual({ stale: true, gapStartedAt: T0 + 500 });
  });
});

describe('pause / resume', () => {
  it('ignores crossings and frames while paused and records the pause as its own gap', () => {
    let state = recordEvents(createCountsState('cam-1', T0), [evIn(1, T0 + 100)]);
    state = pauseCounting(state, T0 + 1000);
    expect(recordEvents(state, [evIn(2, T0 + 2000)])).toBe(state);
    expect(recordFrame(state, T0 + 50_000, config)).toEqual({ state, gap: null });
    expect(streamHealth(state, T0 + 50_000, config).stale).toBe(false);
    state = resumeCounting(state, T0 + 90_000);
    expect(state).toMatchObject({ pausedAt: null, lastFrameAt: T0 + 90_000, totalIn: 1 });
    expect(state.openGaps).toEqual([{ start: T0 + 1000, end: T0 + 90_000, reason: 'paused' }]);
    // The paused stretch is not also reported as a stream gap.
    expect(recordFrame(state, T0 + 90_100, config).gap).toBeNull();
  });

  it('treats a second pause or a resume without a pause as no-ops', () => {
    const paused = pauseCounting(createCountsState('cam-1', T0), T0 + 1000);
    expect(pauseCounting(paused, T0 + 2000)).toBe(paused);
    const live = createCountsState('cam-1', T0);
    expect(resumeCounting(live, T0 + 2000)).toBe(live);
  });
});

describe('fnv1a', () => {
  it('matches the published FNV-1a 32-bit test vectors', () => {
    expect(fnv1a('')).toBe('811c9dc5');
    expect(fnv1a('a')).toBe('e40c292c');
    expect(fnv1a('foobar')).toBe('bf9cf968');
  });
});
