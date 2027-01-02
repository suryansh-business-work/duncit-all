import { describe, expect, it } from 'vitest';
import {
  ROW_SWIPE_ACTION_WIDTH,
  priceLineParts,
  rollingColumns,
  rowSwipeOffset,
  rowSwipeSettle,
} from '../src';

describe('rollingColumns', () => {
  it('lines digits up from the right, rolling a new one up from 0', () => {
    expect(rollingColumns('₹99', '₹120')).toEqual([
      { key: '3', char: '₹', from: null, to: null },
      { key: '2', char: '1', from: 0, to: 1 },
      { key: '1', char: '2', from: 9, to: 2 },
      { key: '0', char: '0', from: 9, to: 0 },
    ]);
  });

  it('rolls everything up from 0 on first sight, and leaves separators still', () => {
    expect(rollingColumns('', '4.5').map((c) => [c.char, c.from, c.to])).toEqual([
      ['4', 0, 4],
      ['.', null, null],
      ['5', 0, 5],
    ]);
  });

  it('has nothing to draw for an empty figure', () => {
    expect(rollingColumns('12', '')).toEqual([]);
  });
});

describe('row swipe', () => {
  it('follows the finger between home and the action width', () => {
    expect(rowSwipeOffset(0, -30)).toBe(-30);
    expect(rowSwipeOffset(0, 40)).toBe(0);
    expect(rowSwipeOffset(0, -500)).toBe(-ROW_SWIPE_ACTION_WIDTH);
    expect(rowSwipeOffset(-ROW_SWIPE_ACTION_WIDTH, 20)).toBe(-68);
  });

  it('opens past halfway and closes before it', () => {
    expect(rowSwipeSettle(-ROW_SWIPE_ACTION_WIDTH / 2)).toBe(-ROW_SWIPE_ACTION_WIDTH);
    expect(rowSwipeSettle(-ROW_SWIPE_ACTION_WIDTH / 2 + 1)).toBe(0);
  });
});

describe('priceLineParts', () => {
  it('splits a line after its ticket price and leaves any other line whole', () => {
    expect(priceLineParts('₹499 + ₹99 at venue', '₹499')).toEqual(['₹499', ' + ₹99 at venue']);
    expect(priceLineParts('₹499', '₹499')).toEqual(['₹499', '']);
    expect(priceLineParts('Pay ₹99 at venue', 'Free')).toEqual(['Pay ₹99 at venue', '']);
  });
});
