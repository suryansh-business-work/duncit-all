import { describe, expect, it } from 'vitest';

import { BAR_SHOWN, barAfterScroll, type BarScrollState } from '../src/bar-on-scroll';

const MAX = 1000;
const walk = (ys: number[], from: BarScrollState = BAR_SHOWN) => ys.reduce((state, y) => barAfterScroll(state, y, MAX), from);

describe('barAfterScroll', () => {
  it('leaves when the reader moves down, and stays away while they keep going', () => {
    expect(walk([10, 30, 60]).hidden).toBe(true);
    expect(walk([10, 30, 60, 400, 900]).hidden).toBe(true);
  });

  it('comes back on the first real move up, measured from the furthest point reached', () => {
    const down = walk([60, 400, 600]);
    expect(barAfterScroll(down, 592, MAX).hidden).toBe(true);
    expect(barAfterScroll(down, 588, MAX)).toEqual({ hidden: false, mark: 588 });
  });

  it('ignores a resting thumb in either direction', () => {
    const shown = walk([600, 500]);
    expect(shown).toEqual({ hidden: false, mark: 500 });
    expect(walk([505, 498, 506], shown).hidden).toBe(false);
    expect(barAfterScroll(shown, 505, MAX)).toBe(shown);
  });

  it('is always there near the top', () => {
    expect(walk([600, 20])).toEqual({ hidden: false, mark: 20 });
  });

  it('does not take a bounce past an end for a move', () => {
    const bottom = walk([600, 1000]);
    expect(walk([1080, 1000], bottom).hidden).toBe(true);
    expect(walk([-60, 0]).hidden).toBe(false);
    expect(barAfterScroll(BAR_SHOWN, 50, -10)).toEqual({ hidden: false, mark: 0 });
  });
});
