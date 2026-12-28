import { describe, expect, it } from 'vitest';
import { duplicateCategoryRows, EMPTY_CATEGORY, isCompleteCategory } from '../src';

const row = (sub_id: string) => ({ ...EMPTY_CATEGORY, super_id: 's1', category_id: 'c1', sub_id });

describe('isCompleteCategory', () => {
  it('takes a row only once all three levels are picked', () => {
    expect(isCompleteCategory(row('coffee'))).toBe(true);
    expect(isCompleteCategory(row(''))).toBe(false);
    expect(isCompleteCategory({ ...row('coffee'), category_id: '' })).toBe(false);
    expect(isCompleteCategory(EMPTY_CATEGORY)).toBe(false);
    expect(isCompleteCategory(null)).toBe(false);
  });
});

describe('duplicateCategoryRows', () => {
  it('flags the later rows that repeat a sub category, never the first or a blank one', () => {
    expect([...duplicateCategoryRows([row('coffee'), row(''), row('tea'), row('coffee'), row(''), row('coffee')])]).toEqual([3, 5]);
  });
});
