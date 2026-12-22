import { DEFAULT_PER_GROUP, MAX_PER_GROUP, MAX_QUERY_CHARS } from '../../globalSearch.constants';
import { mapPool } from '../../globalSearch.pool';
import { cleanSearchText, clampPerGroup } from '../../globalSearch.query';
import { rankHits } from '../../globalSearch.rank';
import type { SearchHit } from '../../globalSearch.types';

describe('cleanSearchText', () => {
  it('folds spaces, tabs and control characters into single spaces and trims', () => {
    expect(cleanSearchText('  rahul \t\n sharma\u0000 ')).toBe('rahul sharma');
  });

  it('refuses text shorter than two characters, including blank or missing', () => {
    expect(() => cleanSearchText('a')).toThrow('Type at least 2 characters');
    expect(() => cleanSearchText('   ')).toThrow('Type at least 2 characters');
    expect(() => cleanSearchText(null)).toThrow('Type at least 2 characters');
    expect(() => cleanSearchText(undefined)).toThrow('Type at least 2 characters');
  });

  it('refuses text over the limit with a BAD_USER_INPUT error and accepts exactly the limit', () => {
    expect(cleanSearchText('x'.repeat(MAX_QUERY_CHARS))).toHaveLength(MAX_QUERY_CHARS);
    try {
      cleanSearchText('x'.repeat(MAX_QUERY_CHARS + 1));
      throw new Error('should have thrown');
    } catch (error) {
      expect((error as { extensions: { code: string } }).extensions.code).toBe('BAD_USER_INPUT');
    }
  });
});

describe('clampPerGroup', () => {
  it('uses the default when absent or not a number', () => {
    expect(clampPerGroup(undefined)).toBe(DEFAULT_PER_GROUP);
    expect(clampPerGroup(null)).toBe(DEFAULT_PER_GROUP);
    expect(clampPerGroup(Number.NaN)).toBe(DEFAULT_PER_GROUP);
    expect(clampPerGroup(Number.POSITIVE_INFINITY)).toBe(DEFAULT_PER_GROUP);
  });

  it('truncates and clamps into 1..MAX', () => {
    expect(clampPerGroup(3.9)).toBe(3);
    expect(clampPerGroup(0)).toBe(1);
    expect(clampPerGroup(-4)).toBe(1);
    expect(clampPerGroup(500)).toBe(MAX_PER_GROUP);
  });
});

const hit = (id: string, title: string, subtitle: string | null = null): SearchHit => ({
  id,
  provider: 'p.x',
  portal: 'p',
  title,
  subtitle,
  path: `/x/${id}`,
});

describe('rankHits', () => {
  it('orders exact, prefix, word-prefix, contains, subtitle, then no match', () => {
    const ranked = rankHits(
      [
        hit('6', 'Unrelated'),
        hit('5', 'Other', 'near the cafe'),
        hit('4', 'Decafe'),
        hit('3', 'Old Cafe Road'),
        hit('2', 'Cafe Mocha'),
        hit('1', 'Cafe'),
      ],
      'cafe'
    );
    expect(ranked.map((h) => h.id)).toEqual(['1', '2', '3', '4', '5', '6']);
  });

  it('is case-insensitive and ignores surrounding spaces in the term', () => {
    expect(rankHits([hit('a', 'Old Cafe'), hit('b', 'CAFE')], '  Cafe ').map((h) => h.id)).toEqual(['b', 'a']);
  });

  it('keeps the table order for equal matches and does not mutate the input', () => {
    const input = [hit('1', 'Cafe One'), hit('2', 'Cafe Two')];
    expect(rankHits(input, 'cafe').map((h) => h.id)).toEqual(['1', '2']);
    expect(input.map((h) => h.id)).toEqual(['1', '2']);
  });
});

describe('mapPool', () => {
  it('returns results in the order of the items', async () => {
    const out = await mapPool([30, 1, 10], 2, async (ms) => {
      await new Promise((resolve) => setTimeout(resolve, ms));
      return ms * 2;
    });
    expect(out).toEqual([60, 2, 20]);
  });

  it('never runs more than the limit at once', async () => {
    let running = 0;
    let peak = 0;
    await mapPool([1, 2, 3, 4, 5, 6], 2, async () => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running -= 1;
    });
    expect(peak).toBe(2);
  });

  it('answers an empty list without starting a worker', async () => {
    const task = jest.fn();
    expect(await mapPool([], 8, task)).toEqual([]);
    expect(task).not.toHaveBeenCalled();
  });
});
