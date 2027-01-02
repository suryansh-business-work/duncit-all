import { describe, expect, it } from 'vitest';
import {
  isScratchDone,
  scratchCellAt,
  SCRATCH_CELLS,
  SCRATCH_COLUMNS,
  SCRATCH_ROWS,
} from '../src';

describe('scratchCellAt', () => {
  it('numbers the tiles row by row from the top left', () => {
    expect(scratchCellAt(0, 0, 240, 48)).toBe(0);
    expect(scratchCellAt(239.9, 0, 240, 48)).toBe(SCRATCH_COLUMNS - 1);
    expect(scratchCellAt(0, 16, 240, 48)).toBe(SCRATCH_COLUMNS);
    expect(scratchCellAt(239.9, 47.9, 240, 48)).toBe(SCRATCH_CELLS - 1);
    expect(SCRATCH_CELLS).toBe(SCRATCH_COLUMNS * SCRATCH_ROWS);
  });

  it('answers nothing outside the panel or before it has a size', () => {
    for (const [x, y] of [[-1, 5], [5, -1], [240, 5], [5, 48]]) {
      expect(scratchCellAt(x, y, 240, 48)).toBeNull();
    }
    expect(scratchCellAt(5, 5, 0, 48)).toBeNull();
    expect(scratchCellAt(5, 5, 240, 0)).toBeNull();
  });
});

describe('isScratchDone', () => {
  it('lets the rest fall once 45% of the foil is gone', () => {
    const needed = Math.ceil(SCRATCH_CELLS * 0.45);
    expect(isScratchDone(needed - 1)).toBe(false);
    expect(isScratchDone(needed)).toBe(true);
  });
});
