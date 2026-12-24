/** The player's time arithmetic: language switch position, `?t=`, resume, seek bar and the A-B loop. */
import { describe, expect, it } from 'vitest';
import {
  FRAME_STEP_SEC,
  LOOP_MIN_SEC,
  NO_LOOP,
  RESUME_END_MARGIN_SEC,
  RESUME_MIN_SEC,
  fractionOfBar,
  loopJump,
  mapLanguagePosition,
  openingPosition,
  parseStartTime,
  seekBarKeyTarget,
  withLoopPoint,
  type Timeline,
} from '../src/learning-player/learningTime';

const chapters = (...starts: number[]) => starts.map((start_sec, index) => ({ start_sec, title: `Chapter ${index + 1}` }));

describe('mapLanguagePosition', () => {
  const from: Timeline = { duration: 300, chapters: chapters(0, 100, 200) };

  it('carries on in the same chapter at the same fraction of it', () => {
    const to: Timeline = { duration: 250, chapters: chapters(0, 50, 150) };
    // 150s is half way through chapter 2 (100..200); chapter 2 of `to` runs 50..150.
    expect(mapLanguagePosition(150, from, to)).toBe(100);
  });

  it('ends the last chapter at the end of each recording', () => {
    const to: Timeline = { duration: 250, chapters: chapters(0, 50, 150) };
    // 250s is half way through the last chapter (200..300); its twin runs 150..250.
    expect(mapLanguagePosition(250, from, to)).toBe(200);
  });

  it('lands on the last chapter of a recording that has fewer chapters', () => {
    const to: Timeline = { duration: 200, chapters: chapters(0, 50) };
    // Chapter 3 of `from` has no twin: the last chapter of `to` (50..200) is used, half way = 125.
    expect(mapLanguagePosition(250, from, to)).toBe(125);
  });

  it('never goes past the end of the chapter, whatever the position', () => {
    const to: Timeline = { duration: 250, chapters: chapters(0, 50, 150) };
    expect(mapLanguagePosition(400, from, to)).toBe(250);
  });

  it('starts a chapter that has no length at its twin start', () => {
    const empty: Timeline = { duration: 100, chapters: chapters(0, 100) };
    const to: Timeline = { duration: 200, chapters: chapters(0, 40) };
    expect(mapLanguagePosition(100, empty, to)).toBe(40);
  });

  it('uses the same fraction of the whole video before the first chapter starts', () => {
    const late: Timeline = { duration: 100, chapters: chapters(10) };
    const to: Timeline = { duration: 200, chapters: chapters(20) };
    expect(mapLanguagePosition(5, late, to)).toBeCloseTo(10, 9);
  });

  it('uses the same fraction of the whole video when either side has no chapters', () => {
    const plain: Timeline = { duration: 120, chapters: [] };
    const short: Timeline = { duration: 60, chapters: [] };
    expect(mapLanguagePosition(30, plain, short)).toBe(15);
    expect(mapLanguagePosition(30, from, { duration: 600, chapters: [] })).toBeCloseTo(60, 9);
    expect(mapLanguagePosition(30, plain, { duration: 600, chapters: chapters(0) })).toBe(150);
  });

  it('stays at the end when the position is past the end of the video', () => {
    expect(mapLanguagePosition(500, { duration: 100, chapters: [] }, { duration: 60, chapters: [] })).toBe(60);
  });

  it('goes to the start when the source length is unknown', () => {
    expect(mapLanguagePosition(30, { duration: 0, chapters: [] }, { duration: 60, chapters: [] })).toBe(0);
  });

  it('treats a negative or non-numeric position as the start', () => {
    const plain: Timeline = { duration: 100, chapters: [] };
    expect(mapLanguagePosition(-20, plain, plain)).toBe(0);
    expect(mapLanguagePosition(Number.NaN, plain, plain)).toBe(0);
    expect(mapLanguagePosition(Number.POSITIVE_INFINITY, plain, plain)).toBe(0);
  });

  it('keeps the same second for a recording on the same timeline, within the target length', () => {
    const plain: Timeline = { duration: 100, chapters: [] };
    expect(mapLanguagePosition(30, plain, { duration: 60, chapters: chapters(0), sameTimeline: true })).toBe(30);
    expect(mapLanguagePosition(90, plain, { duration: 60, chapters: [], sameTimeline: true })).toBe(60);
    expect(mapLanguagePosition(30, { duration: 60, chapters: [], sameTimeline: true }, { duration: 100, chapters: chapters(0) })).toBe(30);
    expect(mapLanguagePosition(-5, plain, { duration: 60, chapters: [], sameTimeline: true })).toBe(0);
  });
});

describe('parseStartTime', () => {
  it.each([
    ['90', 90],
    ['90s', 90],
    ['1m30s', 90],
    ['2m', 120],
    ['1h', 3600],
    ['1h2m3s', 3723],
    ['1h30s', 3630],
    ['  1M30S  ', 90],
    ['1:30', 90],
    ['0:05', 5],
    ['90:00', 5400],
    ['1:02:03', 3723],
    ['0:00', 0],
    ['0', 0],
  ])('reads %j as %d seconds', (raw, seconds) => {
    expect(parseStartTime(raw)).toBe(seconds);
  });

  it.each([[null], [undefined], [''], ['   ']])('has no time for %j', (raw) => {
    expect(parseStartTime(raw)).toBeNull();
  });

  it.each([['abc'], ['h'], ['1x'], ['-5'], ['1.5'], ['1:2:3:4'], [':30'], ['1:'], ['1m 30s'], ['30s1m']])('has no time for the junk %j', (raw) => {
    expect(parseStartTime(raw)).toBeNull();
  });
});

describe('openingPosition', () => {
  const progress = (position_sec: number, completed = false) => ({ position_sec, completed });

  it('opens at the link time first, kept inside the video', () => {
    expect(openingPosition(30, null, 100)).toEqual({ at: 30, resumed: false });
    expect(openingPosition(500, null, 100)).toEqual({ at: 100, resumed: false });
  });

  it('prefers the link time over where the viewer left off', () => {
    expect(openingPosition(20, progress(60), 200)).toEqual({ at: 20, resumed: false });
  });

  it.each([[0], [-4], [Number.NaN], [Number.POSITIVE_INFINITY], [null], [undefined]])('ignores the link time %j', (startAt) => {
    expect(openingPosition(startAt, progress(60), 200)).toEqual({ at: 60, resumed: true });
  });

  it('opens at the start with no progress, or for a finished video', () => {
    expect(openingPosition(null, null, 100)).toEqual({ at: 0, resumed: false });
    expect(openingPosition(undefined, undefined, 100)).toEqual({ at: 0, resumed: false });
    expect(openingPosition(null, progress(50, true), 100)).toEqual({ at: 0, resumed: false });
  });

  it('does not resume a few seconds in, but does from the minimum', () => {
    expect(openingPosition(null, progress(RESUME_MIN_SEC - 0.01), 100)).toEqual({ at: 0, resumed: false });
    expect(openingPosition(null, progress(RESUME_MIN_SEC), 100)).toEqual({ at: RESUME_MIN_SEC, resumed: true });
  });

  it('starts over in the last seconds, but resumes up to the margin', () => {
    const edge = 100 - RESUME_END_MARGIN_SEC;
    expect(openingPosition(null, progress(edge), 100)).toEqual({ at: edge, resumed: true });
    expect(openingPosition(null, progress(edge + 0.01), 100)).toEqual({ at: 0, resumed: false });
  });

  it('resumes when the length is not known yet', () => {
    expect(openingPosition(null, progress(500), 0)).toEqual({ at: 500, resumed: true });
  });
});

describe('fractionOfBar', () => {
  const bar = { left: 100, width: 200 };

  it('is how far across the bar the pointer is', () => {
    expect(fractionOfBar(150, bar)).toBe(0.25);
    expect(fractionOfBar(200, bar)).toBe(0.5);
  });

  it('stops at the ends of the bar', () => {
    expect(fractionOfBar(50, bar)).toBe(0);
    expect(fractionOfBar(900, bar)).toBe(1);
  });

  it('is 0 for a bar with no width', () => {
    expect(fractionOfBar(150, { left: 100, width: 0 })).toBe(0);
    expect(fractionOfBar(150, { left: 100, width: -10 })).toBe(0);
    expect(fractionOfBar(150, { left: 100, width: Number.NaN })).toBe(0);
  });
});

describe('seekBarKeyTarget', () => {
  it.each([
    ['ArrowLeft', 45],
    ['ArrowDown', 45],
    ['ArrowRight', 55],
    ['ArrowUp', 55],
    ['PageDown', 40],
    ['PageUp', 60],
    ['Home', 0],
    ['End', 100],
  ])('moves %s to %d from 50 of 100 in steps of 5', (key, target) => {
    expect(seekBarKeyTarget(key, 50, 100, 5)).toBe(target);
  });

  it('stops at both ends of the video', () => {
    expect(seekBarKeyTarget('ArrowLeft', 2, 100, 5)).toBe(0);
    expect(seekBarKeyTarget('ArrowRight', 98, 100, 5)).toBe(100);
    expect(seekBarKeyTarget('PageUp', 95, 100, 5)).toBe(100);
  });

  it('pages by the step when that is larger than a tenth of the video', () => {
    expect(seekBarKeyTarget('PageUp', 0, 100, 30)).toBe(30);
    expect(seekBarKeyTarget('PageDown', 50, 100, 30)).toBe(20);
  });

  it('has no target for any other key', () => {
    expect(seekBarKeyTarget('Enter', 50, 100, 5)).toBeNull();
    expect(seekBarKeyTarget('a', 50, 100, 5)).toBeNull();
    expect(seekBarKeyTarget('', 50, 100, 5)).toBeNull();
  });

  it('only stops at the start while the length is not known', () => {
    expect(seekBarKeyTarget('ArrowRight', 0, 0, 5)).toBe(5);
    expect(seekBarKeyTarget('ArrowLeft', 2, 0, 5)).toBe(0);
    expect(seekBarKeyTarget('End', 10, 0, 5)).toBe(0);
  });
});

describe('the A-B loop', () => {
  it('starts with no points and a frame is one thirtieth of a second', () => {
    expect(NO_LOOP).toEqual({ a: null, b: null });
    expect(FRAME_STEP_SEC).toBeCloseTo(1 / 30, 10);
    expect(LOOP_MIN_SEC).toBe(0.5);
  });

  describe('withLoopPoint', () => {
    it('sets A, never before the start', () => {
      expect(withLoopPoint(NO_LOOP, 'a', 10)).toEqual({ a: 10, b: null });
      expect(withLoopPoint(NO_LOOP, 'a', -3)).toEqual({ a: 0, b: null });
    });

    it('keeps B when A moves to at least the minimum before it', () => {
      expect(withLoopPoint({ a: 5, b: 20 }, 'a', 10)).toEqual({ a: 10, b: 20 });
      expect(withLoopPoint({ a: 5, b: 20 }, 'a', 20 - LOOP_MIN_SEC)).toEqual({ a: 19.5, b: 20 });
    });

    it('drops B when A moves onto or past it', () => {
      expect(withLoopPoint({ a: 5, b: 20 }, 'a', 25)).toEqual({ a: 25, b: null });
      expect(withLoopPoint({ a: 5, b: 20 }, 'a', 20)).toEqual({ a: 20, b: null });
      expect(withLoopPoint({ a: 5, b: 20 }, 'a', 19.8)).toEqual({ a: 19.8, b: null });
    });

    it('sets B after A', () => {
      expect(withLoopPoint({ a: 10, b: null }, 'b', 20)).toEqual({ a: 10, b: 20 });
      expect(withLoopPoint({ a: 10, b: null }, 'b', 10 + LOOP_MIN_SEC)).toEqual({ a: 10, b: 10.5 });
      expect(withLoopPoint({ a: 10, b: 20 }, 'b', 30)).toEqual({ a: 10, b: 30 });
    });

    it('turns a B without an A, or too close to or before A, into the new A', () => {
      expect(withLoopPoint(NO_LOOP, 'b', 15)).toEqual({ a: 15, b: null });
      expect(withLoopPoint({ a: 10, b: null }, 'b', 10.3)).toEqual({ a: 10.3, b: null });
      expect(withLoopPoint({ a: 10, b: 20 }, 'b', 5)).toEqual({ a: 5, b: null });
      expect(withLoopPoint({ a: 10, b: null }, 'b', -2)).toEqual({ a: 0, b: null });
    });

    it('returns a new loop and leaves the old one alone', () => {
      const before: { a: number | null; b: number | null } = { a: 5, b: 20 };
      withLoopPoint(before, 'a', 25);
      expect(before).toEqual({ a: 5, b: 20 });
      expect(NO_LOOP).toEqual({ a: null, b: null });
    });
  });

  describe('loopJump', () => {
    it('jumps back to A once the playhead reaches B', () => {
      expect(loopJump({ a: 10, b: 20 }, 20)).toBe(10);
      expect(loopJump({ a: 10, b: 20 }, 25)).toBe(10);
    });

    it('stays put inside the loop', () => {
      expect(loopJump({ a: 10, b: 20 }, 19.99)).toBeNull();
      expect(loopJump({ a: 10, b: 20 }, 0)).toBeNull();
    });

    it('does nothing without both points', () => {
      expect(loopJump(NO_LOOP, 50)).toBeNull();
      expect(loopJump({ a: 10, b: null }, 50)).toBeNull();
      expect(loopJump({ a: null, b: 20 }, 50)).toBeNull();
    });
  });
});

describe('parseStartTime — clock parts out of range', () => {
  it.each([['1:75'], ['0:60'], ['1:60:00'], ['1:00:75']])('reads %s as no time at all', (raw) => {
    expect(parseStartTime(raw)).toBeNull();
  });

  it.each([
    ['1:59', 119],
    ['90:30', 5430],
    ['1:59:59', 7199],
  ])('still reads %s as %d seconds', (raw, seconds) => {
    expect(parseStartTime(raw)).toBe(seconds);
  });
});
