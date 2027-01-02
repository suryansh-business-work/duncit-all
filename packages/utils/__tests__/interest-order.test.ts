import { describe, expect, it } from 'vitest';

import { compareByInterest, matchingFirst, preferMatching } from '../src/interest-order';

const items = [
  { id: 'a', matches_interests: false },
  { id: 'b', matches_interests: true },
  { id: 'c' },
  { id: 'd', matches_interests: true },
  { id: 'e', matches_interests: null },
];
const ids = (list: { id: string }[]) => list.map((item) => item.id);

describe('compareByInterest', () => {
  it('puts a marked item ahead and leaves two alike to the caller', () => {
    expect(compareByInterest({ matches_interests: true }, {})).toBeLessThan(0);
    expect(compareByInterest({}, { matches_interests: true })).toBeGreaterThan(0);
    expect(compareByInterest({ matches_interests: false }, { matches_interests: null })).toBe(0);
  });
});

describe('matchingFirst', () => {
  it('lifts the marked items, each half in the order it had', () => {
    expect(ids(matchingFirst(items))).toEqual(['b', 'd', 'a', 'c', 'e']);
  });

  it('returns the same order when nothing is marked, without touching the input', () => {
    const plain = [{ id: 'x' }, { id: 'y', matches_interests: false }];
    const result = matchingFirst(plain);
    expect(ids(result)).toEqual(['x', 'y']);
    expect(result).not.toBe(plain);
  });
});

describe('preferMatching', () => {
  it('draws from the marked items only', () => {
    expect(ids(preferMatching(items))).toEqual(['b', 'd']);
  });

  it('draws from everything when nothing is marked', () => {
    const plain = [{ id: 'x' }, { id: 'y' }];
    expect(ids(preferMatching(plain))).toEqual(['x', 'y']);
    expect(preferMatching([])).toEqual([]);
  });
});
