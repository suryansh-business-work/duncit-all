import { describe, expect, it } from 'vitest';
import { trackerConfigForSensitivity } from '../src/bytetrack';
import { pauseCounting } from '../src/counts';
import { lineWithInsidePoint } from '../src/lineCrossing';
import { createPipelineState, DEFAULT_PIPELINE_CONFIG, pausePipeline, processFrame, resumePipeline } from '../src/pipeline';
import type { FrameResult, PipelineConfig, PipelineState } from '../src/pipeline';
import { itemAt } from '../src/indexed';
import { personBox, ramp, rawOutputs } from './helpers';
import type { RawPerson } from './helpers';

/**
 * End to end, from the four model tensors to the totals — the single call the
 * app makes per processed frame — at 10 fps (100 ms apart).
 */
const T0 = 1_765_000_000_000;
const door = lineWithInsidePoint({ x: 0.1, y: 0.5 }, { x: 0.9, y: 0.5 }, { x: 0.5, y: 0.9 });
const config: PipelineConfig = { ...DEFAULT_PIPELINE_CONFIG, line: door };

function run(frames: RawPerson[][], cfg: PipelineConfig = config, start: PipelineState = createPipelineState('venue-42:door', T0), from = T0 + 100) {
  let state = start;
  const results: FrameResult[] = [];
  frames.forEach((people, i) => {
    const result = processFrame(state, rawOutputs(people), { at: from + i * 100 }, cfg);
    state = result.state;
    results.push(result);
  });
  return { state, results, crossings: results.flatMap((r) => r.crossings) };
}

const walk = (x: number, ys: number[], score = 0.9): RawPerson[][] => ys.map((y) => [{ box: personBox(x, y), score }]);

describe('processFrame', () => {
  it('counts two people walking in side by side as 2 IN', () => {
    const ys = ramp(0.3, 0.85, 11);
    const frames = ys.map((y) => [{ box: personBox(0.35, y) }, { box: personBox(0.6, y) }]);
    const { crossings, results } = run(frames);
    expect(crossings.map((c) => [c.trackId, c.direction])).toEqual([
      [1, 'in'],
      [2, 'in'],
    ]);
    expect(results[results.length - 1]?.totals).toEqual({ in: 2, out: 0, insideNow: 2 });
  });

  it('counts someone who walks in and back out as 1 IN and 1 OUT, leaving nobody inside', () => {
    const ys = [...ramp(0.3, 0.85, 11), ...new Array<number>(20).fill(0.85), ...ramp(0.85, 0.3, 11)];
    const { crossings, results } = run(walk(0.5, ys));
    expect(crossings.map((c) => [c.trackId, c.direction])).toEqual([
      [1, 'in'],
      [1, 'out'],
    ]);
    expect(results[results.length - 1]?.totals).toEqual({ in: 1, out: 1, insideNow: 0 });
  });

  it('counts nothing for a person standing on the line with detector jitter', () => {
    const jitter = Array.from({ length: 80 }, (_, i) => 0.5 + itemAt([0.008, -0.006, 0.004, -0.009, 0.002], i % 5));
    const ys = [...ramp(0.3, 0.5, 4), ...jitter, ...ramp(0.5, 0.3, 4)];
    const { crossings, results } = run(walk(0.5, ys));
    expect(crossings).toEqual([]);
    expect(new Set(results.flatMap((r) => r.tracks.map((t) => t.id)))).toEqual(new Set([1]));
  });

  it('keeps the same id through a few frames of occlusion, and still counts that person once', () => {
    const ys = ramp(0.3, 0.85, 11);
    // Half hidden (low score) for two frames, then fully hidden for two.
    const frames = ys.map((y, i): RawPerson[] => {
      if (i === 3 || i === 4) return [{ box: personBox(0.5, y), score: 0.3 }];
      return i === 5 || i === 6 ? [] : [{ box: personBox(0.5, y) }];
    });
    const { crossings, results } = run(frames);
    expect(results.map((r) => r.tracks.map((t) => t.id))).toEqual(frames.map((f, i) => (i === 5 || i === 6 ? [] : [1])));
    expect(crossings.map((c) => [c.trackId, c.direction])).toEqual([[1, 'in']]);
  });

  it('marks a table occupied from the same tracks', () => {
    const tableCfg: PipelineConfig = {
      ...DEFAULT_PIPELINE_CONFIG,
      zones: [
        {
          tableId: 'T7',
          polygon: [
            { x: 0.1, y: 0.3 },
            { x: 0.5, y: 0.3 },
            { x: 0.5, y: 0.9 },
            { x: 0.1, y: 0.9 },
          ],
        },
      ],
      zone: { ...DEFAULT_PIPELINE_CONFIG.zone, occupiedAfterMs: 1000 },
    };
    const { results } = run(new Array<RawPerson[]>(15).fill([{ box: personBox(0.3, 0.85) }]), tableCfg);
    expect(results.flatMap((r) => r.zoneChanges)).toEqual([{ tableId: 'T7', occupied: true, at: T0 + 1100 }]);
    expect(results.every((r) => r.crossings.length === 0)).toBe(true);
  });

  it('skips frames entirely while counting is paused', () => {
    const start = createPipelineState('venue-42:door', T0);
    const paused = { ...start, counts: pauseCounting(start.counts, T0) };
    const { results, state } = run(walk(0.5, ramp(0.3, 0.85, 11)), config, paused);
    expect(results.every((r) => r.tracks.length === 0 && r.crossings.length === 0)).toBe(true);
    expect(state).toEqual(paused);
    expect(results[0]?.totals).toEqual({ in: 0, out: 0, insideNow: 0 });
  });

  it('starts the tracker over after a stream gap, with ids that keep counting up', () => {
    const before = run(walk(0.5, [0.8, 0.8, 0.8]));
    const after = run(walk(0.5, [0.8, 0.8]), config, before.state, T0 + 60_000);
    expect(after.results[0]?.gap).toEqual({ start: T0 + 300, end: T0 + 60_000, reason: 'stream' });
    expect(after.results[0]?.tracks.map((t) => t.id)).toEqual([2]);
    expect(after.results[1]?.gap).toBeNull();
  });

  it('counts again after a resume, with a fresh tracker and without calling the pause a stream gap', () => {
    const first = run(walk(0.5, [0.3]));
    const resumed = resumePipeline(pausePipeline(first.state, T0 + 200), T0 + 90_000);
    expect(resumed.tracker).toEqual({ frame: 0, nextId: 2, tracks: [] });
    expect(resumed.counts.openGaps).toEqual([{ start: T0 + 200, end: T0 + 90_000, reason: 'paused' }]);
    const after = run(walk(0.5, ramp(0.3, 0.85, 11)), config, resumed, T0 + 90_100);
    expect(after.results[0]?.gap).toBeNull();
    expect(after.crossings.map((c) => [c.trackId, c.direction])).toEqual([[2, 'in']]);
    expect(after.results[after.results.length - 1]?.totals.in).toBe(1);
  });

  it('treats resuming a pipeline that is not paused as a no-op', () => {
    const state = createPipelineState('venue-42:door', T0);
    expect(resumePipeline(state, T0 + 1000)).toBe(state);
  });

  describe('camera sensitivity', () => {
    const high: PipelineConfig = { ...config, tracker: trackerConfigForSensitivity('high') };
    /** A far-away guest the model only scores 0.45, walking in after one empty frame. */
    const faintWalkIn: RawPerson[][] = [[], ...walk(0.5, ramp(0.3, 0.85, 11), 0.45)];

    it('normal misses a guest the model scores 0.45; high counts them once', () => {
      expect(run(faintWalkIn).crossings).toEqual([]);
      const { crossings, results } = run(faintWalkIn, high);
      expect(crossings.map((c) => [c.trackId, c.direction])).toEqual([[1, 'in']]);
      expect(results[results.length - 1]?.totals).toEqual({ in: 1, out: 0, insideNow: 1 });
    });

    it('high never counts or names a one-frame low-score blip, even one on each side of the door', () => {
      const blips: RawPerson[][] = [[], [{ box: personBox(0.5, 0.3), score: 0.45 }], [{ box: personBox(0.5, 0.8), score: 0.45 }], [], []];
      const { crossings, results, state } = run(blips, high);
      expect(crossings).toEqual([]);
      expect(results.every((r) => r.tracks.length === 0)).toBe(true);
      expect(state.tracker.nextId).toBe(1);
    });

    it('high counts a real walker once while a one-frame blip appears beside them', () => {
      const frames = walk(0.3, ramp(0.3, 0.85, 11)).map((people, i) => (i === 6 ? [...people, { box: personBox(0.75, 0.8), score: 0.42 }] : people));
      const { crossings, state } = run(frames, high);
      expect(crossings.map((c) => [c.trackId, c.direction])).toEqual([[1, 'in']]);
      expect(state.tracker.nextId).toBe(2);
    });

    it('high still ignores static clutter scoring under 0.3', () => {
      const clutter = new Array<RawPerson[]>(30).fill([{ box: personBox(0.7, 0.6), score: 0.28 }]);
      const { results } = run([[], ...clutter], high);
      expect(results.every((r) => r.tracks.length === 0)).toBe(true);
    });
  });
});
