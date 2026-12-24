/** The player's keyboard map, its log helper, and the video hook before its element exists. */
import { describe, expect, it, vi } from 'vitest';
import type { KeyboardEvent } from 'react';
import { act, renderHook } from '@testing-library/react';
import { learningKeyHandler, messageOf } from '../src/learning-player/learning';
import { useLearningVideo } from '../src/learning-player/useLearningVideo';

/** A keydown as React hands it over: on the player itself unless `onChild`. */
const keydown = (key: string, onChild = false) => {
  const player = {};
  const event = { key, currentTarget: player, target: onChild ? {} : player, preventDefault: vi.fn() };
  return event as unknown as KeyboardEvent<HTMLElement> & { preventDefault: ReturnType<typeof vi.fn> };
};

describe('messageOf', () => {
  it('keeps only the message of an Error', () => {
    expect(messageOf(new Error('Network down'))).toBe('Network down');
  });

  it('reads anything else thrown as text', () => {
    expect(messageOf('refused')).toBe('refused');
    expect(messageOf(42)).toBe('42');
  });
});

describe('learningKeyHandler', () => {
  it('runs the action a shortcut names and stops the browser scrolling for it', () => {
    const toggle = vi.fn();
    const event = keydown(' ');
    learningKeyHandler({ toggle })(event);
    expect(toggle).toHaveBeenCalledTimes(1);
    expect(event.preventDefault).toHaveBeenCalled();
  });

  it('reads letters whatever their case', () => {
    const captions = vi.fn();
    learningKeyHandler({ captions })(keydown('C'));
    expect(captions).toHaveBeenCalledTimes(1);
  });

  it('leaves a key on a control inside the player to that control', () => {
    const toggle = vi.fn();
    const event = keydown(' ', true);
    learningKeyHandler({ toggle })(event);
    expect(toggle).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it('ignores keys that are no shortcut, and shortcuts this player does not offer', () => {
    const toggle = vi.fn();
    const notAShortcut = keydown('q');
    const mute = keydown('m');
    learningKeyHandler({ toggle })(notAShortcut);
    learningKeyHandler({ toggle })(mute);
    expect(toggle).not.toHaveBeenCalled();
    expect(notAShortcut.preventDefault).not.toHaveBeenCalled();
    expect(mute.preventDefault).not.toHaveBeenCalled();
  });
});

describe('useLearningVideo before its <video> is on the page', () => {
  it('does nothing, and keeps nothing, for a control pressed before the element exists', () => {
    const onPlay = vi.fn();
    const { result, rerender } = renderHook(
      ({ rate }) => useLearningVideo({ rate, preservePitch: true, volume: 1, muted: false, onPlay, onTime: vi.fn(), onEnded: vi.fn() }),
      { initialProps: { rate: 1 } },
    );

    act(() => {
      result.current.toggle();
      result.current.seek(30);
      result.current.keepPlace();
    });
    rerender({ rate: 1.5 });

    expect(result.current.ref.current).toBeNull();
    expect(result.current.position).toBe(0);
    expect(result.current.playing).toBe(false);
    expect(onPlay).not.toHaveBeenCalled();
  });
});
