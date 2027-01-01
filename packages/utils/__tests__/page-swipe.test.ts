import { describe, expect, it } from 'vitest';
import { SWIPE_MENU, SWIPE_MIN_PX, swipeDestination, swipeDirection } from '../src/page-swipe';

describe('swipeDirection', () => {
  it('reads the way a long sideways drag went', () => {
    expect(swipeDirection(-SWIPE_MIN_PX, 0)).toBe('left');
    expect(swipeDirection(SWIPE_MIN_PX, 10)).toBe('right');
  });

  it('ignores a short drag', () => {
    expect(swipeDirection(SWIPE_MIN_PX - 1, 0)).toBeNull();
    expect(swipeDirection(-(SWIPE_MIN_PX - 1), 0)).toBeNull();
  });

  it('ignores a drag that is more down or up than sideways', () => {
    expect(swipeDirection(100, 51)).toBeNull();
    expect(swipeDirection(-100, -80)).toBeNull();
  });
});

describe('swipeDestination', () => {
  const tabs = ['home', 'explore', 'clubs'];

  it('steps to the neighbouring tab', () => {
    expect(swipeDestination(tabs, 'home', 'left')).toBe('explore');
    expect(swipeDestination(tabs, 'clubs', 'right')).toBe('explore');
  });

  it('opens the menu past either end of the bar', () => {
    expect(swipeDestination(tabs, 'home', 'right')).toBe(SWIPE_MENU);
    expect(swipeDestination(tabs, 'clubs', 'left')).toBe(SWIPE_MENU);
  });

  it('goes nowhere from a page that is not a tab', () => {
    expect(swipeDestination(tabs, 'profile', 'left')).toBeNull();
  });
});
