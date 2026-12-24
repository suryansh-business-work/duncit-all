/** runKey: every shortcut reaches the one player command it stands for. */
import { describe, expect, it, vi } from 'vitest';
import { BOOST_STEP, SEEK_LONG_SEC, SEEK_SHORT_SEC, VOLUME_STEP, runKey, type PlayerCommands } from '../src/learning-player/learningCommands';
import { learningKeyFor, type LearningKey } from '../src/learning-player/learningKeys';

/** A set of commands that only count the calls made to them. */
function commands() {
  return {
    toggle: vi.fn(),
    seekBy: vi.fn(),
    seekToPercent: vi.fn(),
    seekToStart: vi.fn(),
    seekToEnd: vi.fn(),
    changeVolume: vi.fn(),
    toggleMute: vi.fn(),
    changeSpeed: vi.fn(),
    toggleFullscreen: vi.fn(),
    toggleTheater: vi.fn(),
    togglePip: vi.fn(),
    cycleCaptions: vi.fn(),
    toggleLanguage: vi.fn(),
    stepFrame: vi.fn(),
    setLoopPoint: vi.fn(),
    clearLoop: vi.fn(),
    snapshot: vi.fn(),
    next: vi.fn(),
    previous: vi.fn(),
    toggleStats: vi.fn(),
    toggleHelp: vi.fn(),
  } satisfies PlayerCommands;
}

type Calls = ReturnType<typeof commands>;
type Action = Exclude<LearningKey['action'], 'seekPercent'>;

/** What each action must call, with what, and nothing else. */
const EXPECTED: Record<Action, [keyof Calls, unknown[]]> = {
  toggle: ['toggle', []],
  back5: ['seekBy', [-5]],
  forward5: ['seekBy', [5]],
  back10: ['seekBy', [-10]],
  forward10: ['seekBy', [10]],
  volumeUp: ['changeVolume', [0.05, 1]],
  volumeDown: ['changeVolume', [-0.05, 1]],
  boostUp: ['changeVolume', [0.1, 3]],
  boostDown: ['changeVolume', [-0.1, 3]],
  mute: ['toggleMute', []],
  fullscreen: ['toggleFullscreen', []],
  theater: ['toggleTheater', []],
  pip: ['togglePip', []],
  captions: ['cycleCaptions', []],
  language: ['toggleLanguage', []],
  slower: ['changeSpeed', [-1]],
  faster: ['changeSpeed', [1]],
  start: ['seekToStart', []],
  end: ['seekToEnd', []],
  frameBack: ['stepFrame', [-1]],
  frameForward: ['stepFrame', [1]],
  loopA: ['setLoopPoint', ['a']],
  loopB: ['setLoopPoint', ['b']],
  loopClear: ['clearLoop', []],
  snapshot: ['snapshot', []],
  next: ['next', []],
  previous: ['previous', []],
  stats: ['toggleStats', []],
  help: ['toggleHelp', []],
};

const EXPECTED_ROWS = Object.entries(EXPECTED) as [Action, [keyof Calls, unknown[]]][];

const totalCalls = (c: Calls) => Object.values(c).reduce((sum, command) => sum + command.mock.calls.length, 0);

describe('the steps', () => {
  it('are 5 % and 10 % of the volume, and 5 s and 10 s of the video', () => {
    expect(VOLUME_STEP).toBe(0.05);
    expect(BOOST_STEP).toBe(0.1);
    expect(SEEK_SHORT_SEC).toBe(5);
    expect(SEEK_LONG_SEC).toBe(10);
  });
});

describe('runKey', () => {
  it.each(EXPECTED_ROWS)('runs %s as one call to its command', (action, [name, args]) => {
    const c = commands();
    runKey({ action }, c);
    expect(c[name]).toHaveBeenCalledTimes(1);
    expect(c[name]).toHaveBeenCalledWith(...args);
    expect(totalCalls(c)).toBe(1);
  });

  it('jumps a digit key to its share of the video', () => {
    const c = commands();
    runKey({ action: 'seekPercent', percent: 40 }, c);
    expect(c.seekToPercent).toHaveBeenCalledWith(40);
    expect(totalCalls(c)).toBe(1);
  });

  it('jumps to the start for the 0 key, and when no share is given', () => {
    const zero = commands();
    runKey({ action: 'seekPercent', percent: 0 }, zero);
    expect(zero.seekToPercent).toHaveBeenCalledWith(0);
    const none = commands();
    runKey({ action: 'seekPercent' }, none);
    expect(none.seekToPercent).toHaveBeenCalledWith(0);
  });

  it('does what a real key press means, for every key the map knows', () => {
    const keys = [' ', 'k', 'ArrowLeft', 'ArrowRight', 'j', 'l', 'ArrowUp', 'ArrowDown', 'm', 'f', 't', 'i', 'c', 'e', '<', '>', 'Home', 'End', ',', '.', '[', ']', '\\', 's', 'n', 'p', 'v', '?', '0', '7'];
    keys.forEach((key) => {
      const c = commands();
      const read = learningKeyFor({ key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false });
      if (!read) throw new Error(`the key ${key} should mean something`);
      runKey(read, c);
      expect(totalCalls(c), `the key ${key}`).toBe(1);
    });
  });

  it('takes the volume up in 5 % steps to 100 %, and in 10 % steps to 300 % with Shift', () => {
    const c = commands();
    [
      { key: 'ArrowUp', shiftKey: false },
      { key: 'ArrowDown', shiftKey: false },
      { key: 'ArrowUp', shiftKey: true },
      { key: 'ArrowDown', shiftKey: true },
    ].forEach(({ key, shiftKey }) => {
      const read = learningKeyFor({ key, shiftKey, ctrlKey: false, metaKey: false, altKey: false });
      if (read) runKey(read, c);
    });
    expect(c.changeVolume.mock.calls).toEqual([
      [0.05, 1],
      [-0.05, 1],
      [0.1, 3],
      [-0.1, 3],
    ]);
  });
});
