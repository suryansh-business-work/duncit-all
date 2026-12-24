/**
 * Watched ranges: coverage is what was really played, merged. Replaying a
 * minute counts once and skipping over a minute counts for nothing.
 */
import { addRange, capRanges, coveredSeconds, mergeRanges } from '../../learningRanges';

describe('mergeRanges', () => {
  it('joins overlapping ranges and sorts them', () => {
    expect(mergeRanges([{ start: 30, end: 40 }, { start: 0, end: 10 }, { start: 5, end: 12 }])).toEqual([
      { start: 0, end: 12 },
      { start: 30, end: 40 },
    ]);
  });

  it('joins ranges one second apart or touching, but not two seconds apart', () => {
    expect(mergeRanges([{ start: 0, end: 5 }, { start: 6, end: 10 }])).toEqual([{ start: 0, end: 10 }]);
    expect(mergeRanges([{ start: 0, end: 5 }, { start: 5, end: 10 }])).toEqual([{ start: 0, end: 10 }]);
    expect(mergeRanges([{ start: 0, end: 5 }, { start: 7, end: 10 }])).toEqual([
      { start: 0, end: 5 },
      { start: 7, end: 10 },
    ]);
  });

  it('keeps the longer end when one range swallows another', () => {
    expect(mergeRanges([{ start: 0, end: 50 }, { start: 10, end: 20 }])).toEqual([{ start: 0, end: 50 }]);
  });

  it('drops empty and backwards ranges and never changes its input', () => {
    expect(mergeRanges([{ start: 4, end: 4 }, { start: 9, end: 2 }, { start: 0, end: 3 }])).toEqual([{ start: 0, end: 3 }]);
    expect(mergeRanges([])).toEqual([]);
    const input = [{ start: 0, end: 5 }, { start: 3, end: 9 }];
    expect(mergeRanges(input)).toEqual([{ start: 0, end: 9 }]);
    expect(input).toEqual([{ start: 0, end: 5 }, { start: 3, end: 9 }]);
  });
});

describe('capRanges', () => {
  it('leaves a short list alone', () => {
    expect(capRanges([{ start: 0, end: 1 }, { start: 10, end: 11 }], 5)).toEqual([{ start: 0, end: 1 }, { start: 10, end: 11 }]);
  });

  it('joins the two neighbours with the smallest gap until the list fits', () => {
    const ranges = [{ start: 0, end: 1 }, { start: 10, end: 11 }, { start: 12, end: 13 }, { start: 50, end: 51 }];
    expect(capRanges(ranges, 3)).toEqual([{ start: 0, end: 1 }, { start: 10, end: 13 }, { start: 50, end: 51 }]);
    expect(capRanges(ranges, 2)).toEqual([{ start: 0, end: 13 }, { start: 50, end: 51 }]);
  });

  it('joins the first two when they are the closest, and keeps at least one range', () => {
    expect(capRanges([{ start: 0, end: 1 }, { start: 3, end: 4 }, { start: 40, end: 41 }], 2)).toEqual([{ start: 0, end: 4 }, { start: 40, end: 41 }]);
    expect(capRanges([{ start: 0, end: 1 }, { start: 3, end: 4 }], 0)).toEqual([{ start: 0, end: 4 }]);
  });

  it('works on a copy', () => {
    const ranges = [{ start: 0, end: 1 }, { start: 3, end: 4 }];
    capRanges(ranges, 1);
    expect(ranges).toEqual([{ start: 0, end: 1 }, { start: 3, end: 4 }]);
  });
});

describe('addRange', () => {
  it('adds a played stretch and merges it with what was played before', () => {
    const first = addRange([], 0, 10, 100);
    expect(first).toEqual([{ start: 0, end: 10 }]);
    expect(addRange(first, 10, 20, 100)).toEqual([{ start: 0, end: 20 }]);
  });

  it('counts a replayed stretch once', () => {
    const once = addRange([], 0, 10, 100);
    expect(coveredSeconds(addRange(once, 2, 8, 100))).toBe(10);
  });

  it('clamps to the length of the video and to zero', () => {
    expect(addRange([], 95, 130, 100)).toEqual([{ start: 95, end: 100 }]);
    expect(addRange([], -5, 4, 100)).toEqual([{ start: 0, end: 4 }]);
  });

  it('adds nothing for a stretch that is empty or entirely past the end', () => {
    expect(addRange([{ start: 0, end: 5 }], 7, 7, 100)).toEqual([{ start: 0, end: 5 }]);
    expect(addRange([{ start: 0, end: 5 }], 120, 130, 100)).toEqual([{ start: 0, end: 5 }]);
  });

  it('does not clamp to the end when the length is unknown', () => {
    expect(addRange([], 0, 500, 0)).toEqual([{ start: 0, end: 500 }]);
  });

  it('keeps the list within the cap', () => {
    const many = [0, 10, 20, 30].reduce((list, start) => addRange(list, start, start + 2, 1000, 3), [] as { start: number; end: number }[]);
    expect(many).toHaveLength(3);
  });

  it('rounds to a thousandth of a second', () => {
    expect(addRange([], 0.12345, 1.98765, 100)).toEqual([{ start: 0.123, end: 1.988 }]);
  });
});

describe('coveredSeconds', () => {
  it('adds up the length of each range', () => {
    expect(coveredSeconds([{ start: 0, end: 10 }, { start: 20, end: 25.5 }])).toBe(15.5);
    expect(coveredSeconds([])).toBe(0);
  });
});
