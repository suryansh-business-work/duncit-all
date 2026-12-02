import { describe, expect, it } from 'vitest';
import { INACTIVITY_MS, initialPlayer, nextEventAfter, playerReducer, previousEventBefore } from '../../../src/pages/clickstream/sessions/replay/player-state';

const EVENTS = [0, 1000, 2000, 12_000, 13_000];

describe('the replay player clock', () => {
  it('starts paused at the beginning, at normal speed, skipping quiet stretches', () => {
    expect(initialPlayer(20_000)).toEqual({ at: 0, duration: 20_000, playing: false, speed: 1, skipInactive: true, seekToken: 0 });
    expect(initialPlayer(-5).duration).toBe(0);
  });

  it('advances only while playing, at its speed', () => {
    const paused = initialPlayer(20_000);
    expect(playerReducer(paused, { type: 'tick', elapsed: 500, eventTimes: EVENTS })).toBe(paused);
    const playing = playerReducer({ ...paused, skipInactive: false }, { type: 'toggle' });
    expect(playerReducer(playing, { type: 'tick', elapsed: 500, eventTimes: EVENTS }).at).toBe(500);
    const fast = playerReducer(playing, { type: 'speed', speed: 4 });
    expect(playerReducer(fast, { type: 'tick', elapsed: 500, eventTimes: EVENTS }).at).toBe(2000);
  });

  it('jumps over a stretch longer than the inactivity limit, landing just before the next event', () => {
    const at2s = { ...initialPlayer(20_000), at: 2000, playing: true };
    const next = playerReducer(at2s, { type: 'tick', elapsed: 100, eventTimes: EVENTS });
    expect(12_000 - 2100).toBeGreaterThan(INACTIVITY_MS);
    expect(next.at).toBe(11_500);
    expect(next.seekToken).toBe(1);
    const noSkip = playerReducer({ ...at2s, skipInactive: false }, { type: 'tick', elapsed: 100, eventTimes: EVENTS });
    expect(noSkip.at).toBe(2100);
    expect(noSkip.seekToken).toBe(0);
  });

  it('stops at the end, and plays from the start when pressed again', () => {
    const nearEnd = { ...initialPlayer(20_000), at: 19_900, playing: true, skipInactive: false };
    const ended = playerReducer(nearEnd, { type: 'tick', elapsed: 500, eventTimes: EVENTS });
    expect(ended).toMatchObject({ at: 20_000, playing: false });
    expect(playerReducer(ended, { type: 'toggle' })).toMatchObject({ at: 0, playing: true, seekToken: 1 });
  });

  it('seeks inside the session only', () => {
    const state = initialPlayer(20_000);
    expect(playerReducer(state, { type: 'seek', at: 25_000 }).at).toBe(20_000);
    expect(playerReducer(state, { type: 'seek', at: -10 }).at).toBe(0);
  });

  it('steps to the next and previous event', () => {
    const at = { ...initialPlayer(20_000), at: 1500 };
    expect(playerReducer(at, { type: 'next', eventTimes: EVENTS }).at).toBe(2000);
    expect(playerReducer(at, { type: 'previous', eventTimes: EVENTS }).at).toBe(1000);
    const last = { ...initialPlayer(20_000), at: 13_000 };
    expect(playerReducer(last, { type: 'next', eventTimes: EVENTS })).toBe(last);
    expect(previousEventBefore(EVENTS, 100)).toBeUndefined();
    expect(nextEventAfter(EVENTS, 13_000)).toBeUndefined();
  });
});
