/**
 * What each key and button does in the Learning player, in one place: seeking
 * (kept inside the video), the volume steps and the 300 % boost, mute, the speed
 * steps, subtitles, frame steps (paused only), and which keys the player leaves
 * to the control that has focus.
 */
import { describe, expect, it, vi } from 'vitest';
import type { KeyboardEvent } from 'react';
import { renderHook } from '@testing-library/react';
import { DEFAULT_PREFS } from '../src/learning-player/learningPrefs';
import { FRAME_STEP_SEC } from '../src/learning-player/learningTime';
import { useLearningCommands } from '../src/learning-player/useLearningCommands';

type Args = Parameters<typeof useLearningCommands>[0];

const mount = (over: Partial<Args> = {}) => {
  const fns = {
    update: vi.fn(),
    toggle: vi.fn(),
    seek: vi.fn(),
    chooseCaptions: vi.fn(),
    toggleLanguage: vi.fn(),
    toggleFullscreen: vi.fn(),
    togglePip: vi.fn(),
    toggleTheater: vi.fn(),
    setLoopPoint: vi.fn(),
    clearLoop: vi.fn(),
    snapshot: vi.fn(),
    onNext: vi.fn(),
    onPrevious: vi.fn(),
    toggleStats: vi.fn(),
    toggleHelp: vi.fn(),
    sayRate: vi.fn(),
    wake: vi.fn(),
  };
  const args: Args = {
    prefs: { ...DEFAULT_PREFS },
    update: fns.update,
    video: { toggle: fns.toggle, seek: fns.seek, position: 50, duration: 100, playing: false },
    captions: { available: ['en', 'hi'], choice: 'en' },
    chooseCaptions: fns.chooseCaptions,
    toggleLanguage: fns.toggleLanguage,
    toggleFullscreen: fns.toggleFullscreen,
    togglePip: fns.togglePip,
    toggleTheater: fns.toggleTheater,
    setLoopPoint: fns.setLoopPoint,
    clearLoop: fns.clearLoop,
    snapshot: fns.snapshot,
    onNext: fns.onNext,
    onPrevious: fns.onPrevious,
    toggleStats: fns.toggleStats,
    toggleHelp: fns.toggleHelp,
    sayRate: fns.sayRate,
    wake: fns.wake,
    ...over,
  };
  const { result } = renderHook(() => useLearningCommands(args));
  return { fns, ...result.current };
};

interface Modifiers {
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
}

/** A keydown as React hands it over, from `target` (a plain element unless told). */
const press = (key: string, modifiers: Modifiers = {}, target: EventTarget | null = document.createElement('div')) => {
  const preventDefault = vi.fn();
  const event = { key, target, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, preventDefault, ...modifiers };
  return { event: event as unknown as KeyboardEvent<HTMLElement>, preventDefault };
};

describe('useLearningCommands — the keys', () => {
  it.each([
    ['f', 'toggleFullscreen'],
    ['t', 'toggleTheater'],
    ['i', 'togglePip'],
    ['e', 'toggleLanguage'],
    ['\\', 'clearLoop'],
    ['s', 'snapshot'],
    ['v', 'toggleStats'],
    ['?', 'toggleHelp'],
    ['n', 'onNext'],
    ['p', 'onPrevious'],
    [' ', 'toggle'],
    ['k', 'toggle'],
  ] as const)('%s runs %s once, and wakes the controls', (key, name) => {
    const { fns, onKeyDown } = mount();
    const { event, preventDefault } = press(key);

    onKeyDown(event);

    expect(fns[name]).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(fns.wake).toHaveBeenCalledTimes(1);
  });

  it('marks loop point A with [ and B with ]', () => {
    const { fns, onKeyDown } = mount();

    onKeyDown(press('[').event);
    onKeyDown(press(']').event);

    expect(fns.setLoopPoint.mock.calls).toEqual([['a'], ['b']]);
  });

  it('does nothing when there is no next or previous video, and still takes the key', () => {
    const { fns, onKeyDown } = mount({ onNext: undefined, onPrevious: undefined });
    const next = press('n');
    const previous = press('p');

    onKeyDown(next.event);
    onKeyDown(previous.event);

    expect(fns.onNext).not.toHaveBeenCalled();
    expect(next.preventDefault).toHaveBeenCalledTimes(1);
    expect(previous.preventDefault).toHaveBeenCalledTimes(1);
  });

  it('wakes the controls on every key, even one the player does not use, and leaves such a key alone', () => {
    const { fns, onKeyDown } = mount();
    const { event, preventDefault } = press('q');

    onKeyDown(event);

    expect(fns.wake).toHaveBeenCalledTimes(1);
    expect(preventDefault).not.toHaveBeenCalled();
  });
});

describe('useLearningCommands — seeking', () => {
  it.each([
    ['ArrowLeft', 45],
    ['ArrowRight', 55],
    ['j', 40],
    ['l', 60],
    ['Home', 0],
    ['End', 100],
    ['0', 0],
    ['5', 50],
    ['9', 90],
  ] as const)('%s seeks to %s seconds from 50 of 100', (key, target) => {
    const { fns, onKeyDown } = mount();

    onKeyDown(press(key).event);

    expect(fns.seek).toHaveBeenCalledWith(target);
  });

  it('clamps a jump to the length of the video and to its start', () => {
    const seekNear = vi.fn();
    const seekStart = vi.fn();
    const near = mount({ video: { toggle: vi.fn(), seek: seekNear, position: 98, duration: 100, playing: false } });
    const start = mount({ video: { toggle: vi.fn(), seek: seekStart, position: 3, duration: 100, playing: false } });

    near.commands.seekBy(10);
    start.commands.seekBy(-10);

    expect(seekNear).toHaveBeenCalledWith(100);
    expect(seekStart).toHaveBeenCalledWith(0);
  });

  it('cannot jump to a share of a video whose length is not known', () => {
    const seek = vi.fn();
    const { onKeyDown } = mount({ video: { toggle: vi.fn(), seek, position: 0, duration: 0, playing: false } });

    onKeyDown(press('5').event);

    expect(seek).not.toHaveBeenCalled();
  });

  it('steps one frame back or forward, and only while paused', () => {
    const paused = mount();
    paused.onKeyDown(press(',').event);
    paused.onKeyDown(press('.').event);
    expect(paused.fns.seek.mock.calls).toEqual([[50 - FRAME_STEP_SEC], [50 + FRAME_STEP_SEC]]);

    const seek = vi.fn();
    const playing = mount({ video: { toggle: vi.fn(), seek, position: 50, duration: 100, playing: true } });
    playing.onKeyDown(press(',').event);
    playing.onKeyDown(press('.').event);
    expect(seek).not.toHaveBeenCalled();
  });
});

describe('useLearningCommands — volume, mute and speed', () => {
  const withPrefs = (prefs: Partial<Args['prefs']>) => mount({ prefs: { ...DEFAULT_PREFS, ...prefs } });

  it.each([
    ['ArrowUp', 0.5, 0.55],
    ['ArrowDown', 0.5, 0.45],
    ['ArrowUp', 1, 1],
    ['ArrowDown', 0.03, 0],
  ] as const)('%s from a volume of %s sets %s (never past 100 %%, never below 0)', (key, from, to) => {
    const { fns, onKeyDown } = withPrefs({ volume: from });

    onKeyDown(press(key).event);

    expect(fns.update).toHaveBeenCalledWith({ volume: to, muted: to === 0 });
  });

  it.each([
    ['ArrowUp', 1, 1.1],
    ['ArrowUp', 2.95, 3],
    ['ArrowDown', 1.05, 0.95],
  ] as const)('Shift + %s from a volume of %s boosts to %s (up to 300 %%)', (key, from, to) => {
    const { fns, onKeyDown } = withPrefs({ volume: from });

    onKeyDown(press(key, { shiftKey: true }).event);

    expect(fns.update).toHaveBeenCalledWith({ volume: to, muted: false });
  });

  it('mutes, and unmutes', () => {
    const muting = withPrefs({ muted: false });
    const unmuting = withPrefs({ muted: true });

    muting.onKeyDown(press('m').event);
    unmuting.onKeyDown(press('m').event);

    expect(muting.fns.update).toHaveBeenCalledWith({ muted: true });
    expect(unmuting.fns.update).toHaveBeenCalledWith({ muted: false });
  });

  it.each([
    ['>', 1, 1.25],
    ['<', 1, 0.75],
    ['>', 4, 4],
    ['<', 0.25, 0.25],
  ] as const)('%s from %sx goes to %sx and says so', (key, from, to) => {
    const { fns, onKeyDown } = withPrefs({ rate: from });

    onKeyDown(press(key).event);

    expect(fns.update).toHaveBeenCalledWith({ rate: to });
    expect(fns.sayRate).toHaveBeenCalledWith(to);
  });
});

describe('useLearningCommands — subtitles', () => {
  it.each([
    ['en', 'hi'],
    ['hi', 'off'],
    ['off', 'en'],
  ] as const)('C from %s picks %s', (choice, next) => {
    const { fns, onKeyDown } = mount({ captions: { available: ['en', 'hi'], choice } });

    onKeyDown(press('c').event);

    expect(fns.chooseCaptions).toHaveBeenCalledWith(next);
  });
});

describe('useLearningCommands — keys that belong to the focused control', () => {
  it('leaves a text box, a select and an editable area their own keys', () => {
    const { fns, onKeyDown } = mount();
    const editable = document.createElement('div');
    Object.defineProperty(editable, 'isContentEditable', { value: true });

    [document.createElement('input'), document.createElement('textarea'), document.createElement('select'), editable].forEach((target) => {
      const { event, preventDefault } = press('f', {}, target);
      onKeyDown(event);
      expect(preventDefault).not.toHaveBeenCalled();
    });

    expect(fns.toggleFullscreen).not.toHaveBeenCalled();
    expect(fns.wake).toHaveBeenCalledTimes(4);
  });

  it('leaves a slider and anything inside a dialog or a menu their arrow keys', () => {
    const { fns, onKeyDown } = mount();
    const slider = document.createElement('div');
    slider.setAttribute('role', 'slider');
    const inside = ['dialog', 'menu', 'listbox'].map((role) => {
      const container = document.createElement('div');
      container.setAttribute('role', role);
      const child = document.createElement('span');
      container.append(child);
      return child;
    });

    [slider, ...inside].forEach((target) => {
      const { event, preventDefault } = press('ArrowRight', {}, target);
      onKeyDown(event);
      expect(preventDefault).not.toHaveBeenCalled();
    });

    expect(fns.seek).not.toHaveBeenCalled();
  });

  it('leaves Space and Enter on a button, a link or a role=button to their click, but takes the other keys from them', () => {
    const { fns, onKeyDown } = mount();
    const roleButton = document.createElement('div');
    roleButton.setAttribute('role', 'button');
    const pressables = [document.createElement('button'), document.createElement('a'), roleButton];

    pressables.forEach((target) => {
      onKeyDown(press(' ', {}, target).event);
      onKeyDown(press('Enter', {}, target).event);
    });
    expect(fns.toggle).not.toHaveBeenCalled();

    pressables.forEach((target) => onKeyDown(press('f', {}, target).event));
    expect(fns.toggleFullscreen).toHaveBeenCalledTimes(3);
  });

  it('takes a key from something that is not an element at all', () => {
    const { fns, onKeyDown } = mount();

    onKeyDown(press('f', {}, null).event);

    expect(fns.toggleFullscreen).toHaveBeenCalledTimes(1);
  });

  it('ignores a shortcut pressed with Ctrl, Cmd or Alt, so the browser keeps its own', () => {
    const { fns, onKeyDown } = mount();

    const held: Modifiers[] = [{ ctrlKey: true }, { metaKey: true }, { altKey: true }];
    held.forEach((modifiers) => {
      const { event, preventDefault } = press('f', modifiers);
      onKeyDown(event);
      expect(preventDefault).not.toHaveBeenCalled();
    });

    expect(fns.toggleFullscreen).not.toHaveBeenCalled();
  });
});

describe('useLearningCommands — End before the length is known', () => {
  it('stays where it is rather than jumping to the start', () => {
    const seek = vi.fn();
    const { onKeyDown } = mount({ video: { toggle: vi.fn(), seek, position: 12, duration: 0, playing: false } });

    onKeyDown(press('End').event);

    expect(seek).not.toHaveBeenCalled();
  });
});
