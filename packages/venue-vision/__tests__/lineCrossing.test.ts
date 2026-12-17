import { describe, expect, it } from 'vitest';
import { createLineState, DEFAULT_LINE_CROSSING_CONFIG, flipLine, lineWithInsidePoint, sideOfLine, stepLine } from '../src/lineCrossing';
import type { CountingLine, LineCrossingConfig, LineState } from '../src/lineCrossing';
import type { CrossingEvent, Track } from '../src/types';
import { personBox, ramp, track } from './helpers';

const config = DEFAULT_LINE_CROSSING_CONFIG;
/** A horizontal door line across the middle of the frame; the venue is below it. */
const door = lineWithInsidePoint({ x: 0.1, y: 0.5 }, { x: 0.9, y: 0.5 }, { x: 0.5, y: 0.9 });

/** Feeds frames 100 ms apart (10 fps); each frame lists the tracks seen. */
function run(frames: Track[][], line: CountingLine = door, cfg: LineCrossingConfig = config, start = 0) {
  let state: LineState = createLineState();
  const events: CrossingEvent[] = [];
  frames.forEach((tracks, i) => {
    const step = stepLine(state, line, tracks, start + i * 100, cfg);
    state = step.state;
    events.push(...step.events);
  });
  return { state, events };
}

/** One person whose feet follow `ys` at x = 0.5. */
const path = (id: number, ys: number[], x = 0.5) => ys.map((y) => [track(id, personBox(x, y))]);

describe('lineWithInsidePoint / flipLine / sideOfLine', () => {
  it('puts the tapped point on the inside, whichever way the line was drawn', () => {
    const reversed = lineWithInsidePoint({ x: 0.9, y: 0.5 }, { x: 0.1, y: 0.5 }, { x: 0.5, y: 0.9 });
    for (const line of [door, reversed]) {
      expect(sideOfLine(line, { x: 0.5, y: 0.8 }, 0.02, 0)).toBe(1);
      expect(sideOfLine(line, { x: 0.5, y: 0.2 }, 0.02, 0)).toBe(-1);
    }
    expect(door.insideSign).not.toBe(reversed.insideSign);
  });

  it('flipLine swaps inside and outside', () => {
    expect(sideOfLine(flipLine(door), { x: 0.5, y: 0.8 }, 0.02, 0)).toBe(-1);
    expect(flipLine(flipLine(door))).toEqual(door);
  });

  it('is 0 inside the dead band, past the ends of the segment, and for a line with no length', () => {
    expect(sideOfLine(door, { x: 0.5, y: 0.51 }, 0.02, 0)).toBe(0);
    expect(sideOfLine(door, { x: 0.98, y: 0.8 }, 0.02, 0.05)).toBe(0);
    expect(sideOfLine(door, { x: 0.02, y: 0.8 }, 0.02, 0.05)).toBe(0);
    expect(sideOfLine(door, { x: 0.02, y: 0.8 }, 0.02, 0.2)).toBe(1);
    expect(sideOfLine({ x1: 0.5, y1: 0.5, x2: 0.5, y2: 0.5, insideSign: 1 }, { x: 0.5, y: 0.8 }, 0.02, 0.1)).toBe(0);
  });
});

describe('stepLine', () => {
  it('counts one IN for a person walking in', () => {
    const { events } = run(path(7, ramp(0.3, 0.8, 10)));
    expect(events).toEqual([{ trackId: 7, direction: 'in', at: 600 }]);
  });

  it('counts two people walking in side by side once each', () => {
    const ys = ramp(0.3, 0.8, 10);
    const frames = ys.map((y) => [track(1, personBox(0.35, y)), track(2, personBox(0.6, y))]);
    const { events } = run(frames);
    expect(events.map((e) => [e.trackId, e.direction])).toEqual([
      [1, 'in'],
      [2, 'in'],
    ]);
  });

  it('counts 1 IN and 1 OUT for someone who walks in and back out', () => {
    const ys = [...ramp(0.3, 0.8, 10), ...new Array<number>(20).fill(0.8), ...ramp(0.8, 0.3, 10)];
    const { events } = run(path(3, ys));
    expect(events.map((e) => e.direction)).toEqual(['in', 'out']);
  });

  it('counts nothing for someone who stands on the line and sways', () => {
    const sway = Array.from({ length: 60 }, (_, i) => (i % 2 === 0 ? 0.51 : 0.49));
    const ys = [...ramp(0.3, 0.5, 4), ...sway, ...ramp(0.5, 0.3, 4)];
    expect(run(path(4, ys)).events).toEqual([]);
  });

  it('needs confirmFrames in a row on the new side, so a one-frame lunge never counts', () => {
    const lunge = [0.3, 0.3, 0.6, 0.3, 0.6, 0.3, 0.3];
    expect(run(path(5, lunge)).events).toEqual([]);
    expect(run(path(5, [0.3, 0.6, 0.3]), door, { ...config, confirmFrames: 1, cooldownMs: 0 }).events.map((e) => e.direction)).toEqual(['in', 'out']);
  });

  it('does not count someone first seen in the dead band, nor someone first seen already inside', () => {
    expect(run(path(6, [0.5, 0.5, 0.6, 0.7, 0.8])).events).toEqual([]);
    expect(run(path(6, [0.8, 0.8, 0.8])).events).toEqual([]);
  });

  it('holds a step back out inside the cooldown, and cancels it if they step in again', () => {
    // In at 600 ms, back out at 900 ms, in again at 1100 ms: one IN.
    const ys = [0.3, 0.3, 0.3, 0.3, 0.3, 0.6, 0.6, 0.6, 0.3, 0.3, 0.6, 0.6, ...new Array<number>(30).fill(0.7)];
    const { events } = run(path(8, ys));
    expect(events).toEqual([{ trackId: 8, direction: 'in', at: 600 }]);
  });

  it('counts the held step back out once the cooldown ends if they stay out', () => {
    const ys = [0.3, 0.3, 0.3, 0.3, 0.3, 0.6, 0.6, 0.6, 0.3, 0.3, ...new Array<number>(20).fill(0.25)];
    const { events } = run(path(8, ys));
    expect(events).toEqual([
      { trackId: 8, direction: 'in', at: 600 },
      { trackId: 8, direction: 'out', at: 2100 },
    ]);
  });

  it('ignores a person walking past beyond the ends of the door', () => {
    expect(run(path(9, ramp(0.3, 0.8, 10), 0.99)).events).toEqual([]);
  });

  it('keeps an unseen track for forgetAfterMs, then forgets it', () => {
    const frames = [...path(1, [0.3, 0.3]), ...new Array<Track[]>(10).fill([])];
    expect(run(frames).state.tracks.map((t) => t.trackId)).toEqual([1]);
    const long = [...path(1, [0.3, 0.3]), ...new Array<Track[]>(60).fill([])];
    expect(run(long).state.tracks).toEqual([]);
  });

  it('counts a held crossing when the track is forgotten, dated when it was last seen', () => {
    // In at 600 ms, back out at 900 ms (held by the cooldown), then gone from view.
    const frames = [...path(2, [0.3, 0.3, 0.3, 0.3, 0.3, 0.6, 0.6, 0.6, 0.3, 0.3]), ...new Array<Track[]>(60).fill([])];
    const { events, state } = run(frames);
    expect(events).toEqual([
      { trackId: 2, direction: 'in', at: 600 },
      { trackId: 2, direction: 'out', at: 900 },
    ]);
    expect(state.tracks).toEqual([]);
  });

  it('measures the center instead of the feet when configured', () => {
    // Feet cross at y 0.6, the box centre (0.15 higher) does not.
    const ys = [0.3, 0.3, 0.6, 0.6, 0.6];
    expect(run(path(1, ys)).events).toHaveLength(1);
    expect(run(path(1, ys), door, { ...config, anchor: 'center' }).events).toEqual([]);
  });
});
