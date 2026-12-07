import { describe, expect, it } from 'vitest';
import { missingScope, pickScope, sortCategories } from '../src/categories';
import { EMPTY_SCOPE } from '../src/flow';
import { copy, SUPERS } from '../src/testing';

describe('sortCategories', () => {
  it("hides retired options and orders by the admin's sort, then by name", () => {
    const options = [...SUPERS, { id: 's3', name: 'Books', sort_order: 1 }, { id: 's4', name: 'Zines', sort_order: null }, { id: 's5', name: 'Yarn' }];
    expect(sortCategories(options).map((c) => c.name)).toEqual(['Yarn', 'Zines', 'Arts', 'Books', 'Sports']);
  });

  it('drops options switched off by the admin and leaves the input untouched', () => {
    const options = [
      { id: 'a', name: 'Kept', is_active: true },
      { id: 'b', name: 'Retired', is_active: false },
    ];
    expect(sortCategories(options).map((c) => c.id)).toEqual(['a']);
    expect(options).toHaveLength(2);
  });
});

describe('missingScope', () => {
  const full = { super_category_id: 's', category_id: 'c', sub_category_id: 'u' };

  it('asks for the super category first', () => {
    expect(missingScope(EMPTY_SCOPE, 3, 3, copy)).toBe(copy.pickSuper);
  });

  it('asks for a category only when the super category has some', () => {
    const scope = { ...EMPTY_SCOPE, super_category_id: 's' };
    expect(missingScope(scope, 2, 0, copy)).toBe(copy.pickCategory);
    expect(missingScope(scope, 0, 0, copy)).toBeNull();
  });

  it('asks for a sub-category only when the category has some', () => {
    const scope = { ...full, sub_category_id: '' };
    expect(missingScope(scope, 1, 4, copy)).toBe(copy.pickSub);
    expect(missingScope(scope, 1, 0, copy)).toBeNull();
  });

  it('is satisfied once every offered level is picked', () => {
    expect(missingScope(full, 1, 1, copy)).toBeNull();
  });
});

describe('pickScope', () => {
  const full = { super_category_id: 's', category_id: 'c', sub_category_id: 'u' };

  it('a new super category clears the category and sub-category', () => {
    expect(pickScope(full, 'super_category_id', 's2')).toEqual({ super_category_id: 's2', category_id: '', sub_category_id: '' });
  });

  it('a new category keeps the super category and clears the sub-category', () => {
    expect(pickScope(full, 'category_id', 'c2')).toEqual({ super_category_id: 's', category_id: 'c2', sub_category_id: '' });
  });

  it('a new sub-category changes only itself', () => {
    expect(pickScope(full, 'sub_category_id', 'u2')).toEqual({ ...full, sub_category_id: 'u2' });
  });
});
