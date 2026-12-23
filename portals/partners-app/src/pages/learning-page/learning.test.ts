import { describe, expect, it, vi } from 'vitest';
import type { KeyboardEvent } from 'react';
import { PARTNER_SECTIONS } from '../../config/partner-sections';
import { learningKeyHandler, messageOf, STUDIO_LEARNING_APP } from './learning';

/** A keydown as React hands it over: on the player itself unless `onChild`. */
const keydown = (key: string, onChild = false) => {
  const player = {};
  const event = { key, currentTarget: player, target: onChild ? {} : player, preventDefault: vi.fn() };
  return event as unknown as KeyboardEvent<HTMLElement> & { preventDefault: ReturnType<typeof vi.fn> };
};

describe('STUDIO_LEARNING_APP', () => {
  it('lists each studio under the duncit.com/apps id Support tags its Learnings with', () => {
    expect(STUDIO_LEARNING_APP).toEqual({ VENUE: 'venue', HOST: 'host', CLUB: 'club', ECOMM: 'brand' });
  });

  it('names an apps id for every studio this console offers', () => {
    for (const section of PARTNER_SECTIONS) {
      expect(STUDIO_LEARNING_APP[section.mode]).toMatch(/^[a-z]+$/);
    }
  });
});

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
