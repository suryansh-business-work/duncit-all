/** What a tap on the picture means, and when the player floats as the mini player. */
import { describe, expect, it } from 'vitest';
import {
  FLASH_MS,
  TAP_SLOP_PX,
  TAP_WINDOW_MS,
  doubleTapAction,
  isDoubleTap,
  isScroll,
  tapZone,
  type TapMemory,
} from '../src/learning-player/learningTap';
import {
  MINI_THRESHOLDS,
  MINI_VISIBLE_RATIO,
  isOutOfView,
  showsMini,
  stillDismissed,
  type MiniInputs,
} from '../src/learning-player/learningMini';

describe('tapZone', () => {
  it('splits the picture into thirds', () => {
    expect(tapZone(0, 300)).toBe('left');
    expect(tapZone(99, 300)).toBe('left');
    expect(tapZone(150, 300)).toBe('middle');
    expect(tapZone(201, 300)).toBe('right');
    expect(tapZone(300, 300)).toBe('right');
  });

  it('keeps the dividing lines in the middle', () => {
    expect(tapZone(100, 300)).toBe('middle');
    expect(tapZone(200, 300)).toBe('middle');
  });

  it('puts a tap outside the picture in the nearest third', () => {
    expect(tapZone(-20, 300)).toBe('left');
    expect(tapZone(900, 300)).toBe('right');
  });

  it('is the middle when the picture has no width', () => {
    expect(tapZone(10, 0)).toBe('middle');
    expect(tapZone(10, -5)).toBe('middle');
    expect(tapZone(10, Number.NaN)).toBe('middle');
  });
});

describe('isDoubleTap', () => {
  const last: TapMemory = { at: 1000, zone: 'left' };

  it('is false for a first tap', () => {
    expect(isDoubleTap(null, 1000, 'left')).toBe(false);
  });

  it('is true for a second tap in the same third within the window', () => {
    expect(isDoubleTap(last, 1100, 'left')).toBe(true);
    expect(isDoubleTap(last, 1000 + TAP_WINDOW_MS, 'left')).toBe(true);
  });

  it('is false once the window has passed', () => {
    expect(isDoubleTap(last, 1000 + TAP_WINDOW_MS + 1, 'left')).toBe(false);
  });

  it('is false for a tap in another third, however quick', () => {
    expect(isDoubleTap(last, 1050, 'right')).toBe(false);
    expect(isDoubleTap(last, 1050, 'middle')).toBe(false);
  });
});

describe('doubleTapAction', () => {
  it('skips back on the left, forward on the right and goes full screen in the middle', () => {
    expect(doubleTapAction('left')).toBe('back');
    expect(doubleTapAction('right')).toBe('forward');
    expect(doubleTapAction('middle')).toBe('fullscreen');
  });
});

describe('isScroll', () => {
  it('is false for a finger that stayed put or moved within the slop', () => {
    expect(isScroll({ x: 5, y: 5 }, { x: 5, y: 5 })).toBe(false);
    expect(isScroll({ x: 0, y: 0 }, { x: 6, y: 8 })).toBe(false);
    expect(isScroll({ x: 0, y: 0 }, { x: TAP_SLOP_PX, y: 0 })).toBe(false);
  });

  it('is true once it travelled further than the slop, in any direction', () => {
    expect(isScroll({ x: 0, y: 0 }, { x: 0, y: 11 })).toBe(true);
    expect(isScroll({ x: 20, y: 20 }, { x: 9, y: 20 })).toBe(true);
    expect(isScroll({ x: 0, y: 0 }, { x: 8, y: 8 })).toBe(true);
  });

  it('measures the straight line, not each axis', () => {
    // 7 + 7 along the axes is 14, but the line between the points is 9.9 px.
    expect(isScroll({ x: 0, y: 0 }, { x: 7, y: 7 })).toBe(false);
  });
});

describe('the timings', () => {
  it('are a quick double tap, a small slop and a short flash', () => {
    expect(TAP_WINDOW_MS).toBe(300);
    expect(TAP_SLOP_PX).toBe(10);
    expect(FLASH_MS).toBe(600);
  });
});

describe('isOutOfView', () => {
  it('is true when the player is not on screen at all, whatever the ratio says', () => {
    expect(isOutOfView({ isIntersecting: false, intersectionRatio: 0 })).toBe(true);
    expect(isOutOfView({ isIntersecting: false, intersectionRatio: 1 })).toBe(true);
  });

  it('is true while less than a quarter is showing', () => {
    expect(isOutOfView({ isIntersecting: true, intersectionRatio: 0 })).toBe(true);
    expect(isOutOfView({ isIntersecting: true, intersectionRatio: MINI_VISIBLE_RATIO - 0.01 })).toBe(true);
  });

  it('is false from a quarter showing up to all of it', () => {
    expect(isOutOfView({ isIntersecting: true, intersectionRatio: MINI_VISIBLE_RATIO })).toBe(false);
    expect(isOutOfView({ isIntersecting: true, intersectionRatio: 1 })).toBe(false);
  });
});

describe('MINI_THRESHOLDS', () => {
  it('is ascending, from 0 to 1, and reports exactly at the visible ratio', () => {
    expect(MINI_THRESHOLDS[0]).toBe(0);
    expect(MINI_THRESHOLDS[MINI_THRESHOLDS.length - 1]).toBe(1);
    expect(MINI_THRESHOLDS).toContain(MINI_VISIBLE_RATIO);
    expect([...MINI_THRESHOLDS]).toEqual([...MINI_THRESHOLDS].sort((a, b) => a - b));
  });
});

describe('showsMini', () => {
  const floating: MiniInputs = { started: true, enabled: true, outOfView: true, dismissed: false, suspended: false };

  it('floats a started player that is out of view, allowed, not closed and not already on its own', () => {
    expect(showsMini(floating)).toBe(true);
  });

  it.each<[string, Partial<MiniInputs>]>([
    ['it has not started', { started: false }],
    ['the viewer turned it off', { enabled: false }],
    ['the player is in view', { outOfView: false }],
    ['the viewer closed it', { dismissed: true }],
    ['it is full screen or picture-in-picture', { suspended: true }],
  ])('does not float when %s', (_reason, change) => {
    expect(showsMini({ ...floating, ...change })).toBe(false);
  });
});

describe('stillDismissed', () => {
  it('lasts only while the player is closed and still out of view', () => {
    expect(stillDismissed(true, true)).toBe(true);
    expect(stillDismissed(true, false)).toBe(false);
    expect(stillDismissed(false, true)).toBe(false);
    expect(stillDismissed(false, false)).toBe(false);
  });
});

describe('isDoubleTap — time running backwards', () => {
  it('does not take a tap stamped before the last one for its second', () => {
    expect(isDoubleTap({ at: 1000, zone: 'left' }, 900, 'left')).toBe(false);
  });
});
