/** Watch-time beats: what one beat says, the hidden-tab clock and the session id. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BEAT_INTERVAL_MS,
  MAX_BEAT_FAILURES,
  MAX_BEAT_SEC,
  buildBeat,
  clampBeatSec,
  hiddenMsAt,
  newSessionId,
  withVisibility,
  type BeatContext,
  type BeatWindow,
  type HiddenClock,
} from '../src/learning-player/learningHeartbeat';

const moment = (position: number, wallAt: number, hiddenMs = 0): BeatWindow => ({ position, wallAt, hiddenMs });

const context: BeatContext = { tutorialId: 'tut-1', sessionId: 'sess-1', seq: 3, speed: 1, muted: false };

describe('the beat limits', () => {
  it('sends about every five seconds, claims at most thirty, and gives up after five failures', () => {
    expect(BEAT_INTERVAL_MS).toBe(5000);
    expect(MAX_BEAT_SEC).toBe(30);
    expect(MAX_BEAT_FAILURES).toBe(5);
  });
});

describe('clampBeatSec', () => {
  it.each([
    [5, 5],
    [1.23456, 1.235],
    [0.4999, 0.5],
    [30, 30],
    [100, 30],
    [29.9996, 30],
  ])('reads %d seconds as %d', (value, seconds) => {
    expect(clampBeatSec(value)).toBe(seconds);
  });

  it.each([[0], [-3], [0.0004], [Number.NaN], [Number.POSITIVE_INFINITY], [Number.NEGATIVE_INFINITY]])('reads %d as no time', (value) => {
    expect(clampBeatSec(value)).toBe(0);
  });
});

describe('the hidden-tab clock', () => {
  it('counts the total, and the time since the tab went hidden while it is hidden', () => {
    expect(hiddenMsAt({ total: 100, since: null }, 500)).toBe(100);
    expect(hiddenMsAt({ total: 100, since: 200 }, 500)).toBe(400);
  });

  it('never counts a negative stretch', () => {
    expect(hiddenMsAt({ total: 100, since: 600 }, 500)).toBe(100);
  });

  it('starts counting when the tab goes hidden', () => {
    expect(withVisibility({ total: 50, since: null }, true, 1000)).toEqual({ total: 50, since: 1000 });
  });

  it('keeps the first moment when the tab is reported hidden again', () => {
    const clock: HiddenClock = { total: 50, since: 1000 };
    expect(withVisibility(clock, true, 1500)).toBe(clock);
  });

  it('adds the stretch to the total when the tab is shown, and stops counting', () => {
    expect(withVisibility({ total: 50, since: 1000 }, false, 1800)).toEqual({ total: 850, since: null });
  });

  it('is unchanged when a tab that is shown is shown again', () => {
    expect(withVisibility({ total: 50, since: null }, false, 1800)).toEqual({ total: 50, since: null });
  });

  it('adds up several hidden stretches', () => {
    let clock: HiddenClock = { total: 0, since: null };
    clock = withVisibility(clock, true, 1000);
    clock = withVisibility(clock, false, 1800);
    clock = withVisibility(clock, true, 3000);
    expect(hiddenMsAt(clock, 3500)).toBe(1300);
    clock = withVisibility(clock, false, 4000);
    expect(clock).toEqual({ total: 1800, since: null });
  });
});

describe('buildBeat', () => {
  it('says how far the video advanced and how long that took', () => {
    expect(buildBeat(moment(10, 1000), moment(15, 6000), context)).toEqual({
      tutorial_id: 'tut-1',
      session_id: 'sess-1',
      seq: 3,
      position_sec: 15,
      played_sec: 5,
      wall_sec: 5,
      speed: 1,
      muted: false,
      tab_hidden: false,
    });
  });

  it('leaves out the language, the seek and the end when there are none', () => {
    const beat = buildBeat(moment(0, 0), moment(5, 5000), context);
    expect(beat).not.toBeNull();
    ['language', 'seek_from_sec', 'seek_to_sec', 'ended'].forEach((field) => expect(beat).not.toHaveProperty(field));
  });

  it('carries the speed and the muted flag', () => {
    expect(buildBeat(moment(0, 0), moment(10, 5000), { ...context, speed: 2, muted: true })).toMatchObject({ played_sec: 10, wall_sec: 5, speed: 2, muted: true });
  });

  it('carries the language it was heard in', () => {
    expect(buildBeat(moment(0, 0), moment(5, 5000), { ...context, language: 'hi' })).toMatchObject({ language: 'hi' });
  });

  it('claims at most thirty seconds, of video and of the clock', () => {
    expect(buildBeat(moment(0, 0), moment(500, 600_000), context)).toMatchObject({ played_sec: 30, wall_sec: 30, position_sec: 500 });
  });

  it('rounds to the millisecond', () => {
    expect(buildBeat(moment(10, 0), moment(12.34567, 2345.678), context)).toMatchObject({ position_sec: 12.346, played_sec: 2.346, wall_sec: 2.346 });
  });

  it('has nothing to say when the video did not advance, or went back', () => {
    expect(buildBeat(moment(10, 0), moment(10, 5000), context)).toBeNull();
    expect(buildBeat(moment(10, 0), moment(4, 5000), context)).toBeNull();
    expect(buildBeat(moment(Number.NaN, 0), moment(4, 5000), context)).toBeNull();
    expect(buildBeat(moment(10, 0), moment(10, 5000), { ...context, seek: null })).toBeNull();
  });

  it('says the video ended even when it did not advance', () => {
    expect(buildBeat(moment(100, 0), moment(100, 5000), { ...context, ended: true })).toMatchObject({ ended: true, played_sec: 0, position_sec: 100 });
  });

  it('carries a seek made since the last beat, even when the video did not advance', () => {
    const beat = buildBeat(moment(10, 0), moment(10, 5000), { ...context, seek: { from: 30, to: 50 } });
    expect(beat).toMatchObject({ seek_from_sec: 30, seek_to_sec: 50, played_sec: 0 });
  });

  it('never reports a seek before the start', () => {
    expect(buildBeat(moment(0, 0), moment(0, 1000), { ...context, seek: { from: -5, to: -1 } })).toMatchObject({ seek_from_sec: 0, seek_to_sec: 0 });
  });

  it('never reports a position before the start', () => {
    expect(buildBeat(moment(-10, 0), moment(-5, 5000), context)?.position_sec).toBe(0);
  });

  it('reports the hidden tab only when more than half of the window was hidden', () => {
    const hiddenFor = (ms: number) => buildBeat(moment(0, 0, 0), moment(10, 10_000, ms), context)?.tab_hidden;
    expect(hiddenFor(0)).toBe(false);
    expect(hiddenFor(5000)).toBe(false);
    expect(hiddenFor(5001)).toBe(true);
    expect(hiddenFor(10_000)).toBe(true);
  });

  it('measures the hidden time of this window only', () => {
    expect(buildBeat(moment(0, 0, 4000), moment(10, 10_000, 4000), context)?.tab_hidden).toBe(false);
    expect(buildBeat(moment(0, 0, 4000), moment(10, 10_000, 9000), context)?.tab_hidden).toBe(false);
    expect(buildBeat(moment(0, 0, 4000), moment(10, 10_000, 9500), context)?.tab_hidden).toBe(true);
  });

  it('does not call a window hidden when no time passed on the clock', () => {
    expect(buildBeat(moment(0, 5000, 0), moment(5, 5000, 3000), context)?.tab_hidden).toBe(false);
    expect(buildBeat(moment(0, 5000, 0), moment(5, 4000, 3000), context)?.tab_hidden).toBe(false);
  });

  it('does not call a window hidden when the hidden total went down', () => {
    expect(buildBeat(moment(0, 0, 5000), moment(5, 5000, 1000), context)?.tab_hidden).toBe(false);
  });
});

describe('newSessionId', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('is the id the browser makes when it can', () => {
    expect(newSessionId(Math.random, () => 'uuid-from-browser')).toBe('uuid-from-browser');
  });

  it('uses the browser own randomUUID by default', () => {
    vi.stubGlobal('crypto', { randomUUID: () => '123e4567-e89b-42d3-a456-426614174000' });
    expect(newSessionId()).toBe('123e4567-e89b-42d3-a456-426614174000');
  });

  it.each([
    ['there is no crypto', undefined],
    ['crypto has no randomUUID', {}],
  ])('makes an id from the time and a random number when %s', (_reason, crypto) => {
    vi.stubGlobal('crypto', crypto);
    vi.useFakeTimers();
    vi.setSystemTime(new Date(1_700_000_000_000));
    const id = newSessionId(() => 0.5);
    expect(id).toBe(`s${(1_700_000_000_000).toString(36)}${Math.floor(0.5 * 36 ** 8).toString(36)}`);
    expect(id.startsWith('s')).toBe(true);
  });

  it('makes a different id for a different random number, and the same one for the same', () => {
    vi.stubGlobal('crypto', undefined);
    vi.useFakeTimers();
    vi.setSystemTime(new Date(1_700_000_000_000));
    const ids = [0.1, 0.2, 0.3, 0.1].map((value) => newSessionId(() => value));
    expect(new Set(ids.slice(0, 3)).size).toBe(3);
    expect(ids[3]).toBe(ids[0]);
  });

  it('is made of letters and digits only, so it is safe in a URL', () => {
    vi.stubGlobal('crypto', undefined);
    expect(newSessionId(() => 0.999999)).toMatch(/^s[0-9a-z]+$/);
    expect(newSessionId(() => 0)).toMatch(/^s[0-9a-z]+$/);
  });
});

describe('buildBeat — a window longer than a beat can carry', () => {
  it('judges the hidden tab against the real time, not the capped figure the server is told', () => {
    const longWindow = (hiddenMs: number) => buildBeat(moment(0, 0, 0), moment(10, 60_000, hiddenMs), context);
    expect(longWindow(20_000)).toMatchObject({ wall_sec: 30, tab_hidden: false });
    expect(longWindow(40_000)).toMatchObject({ wall_sec: 30, tab_hidden: true });
  });
});
