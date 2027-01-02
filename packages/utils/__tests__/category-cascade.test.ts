import { describe, expect, it } from 'vitest';
import {
  cascadeRows,
  categoriesUnder,
  categoryPath,
  subsUnder,
  superCategories,
} from '../src/category-cascade';

const TREE = [
  { id: 's1', name: 'For You', level: 'SUPER', parent_id: null },
  { id: 's2', name: 'For Your Pet', level: 'SUPER', parent_id: null },
  { id: 'c1', name: 'Sports', level: 'CATEGORY', parent_id: 's1' },
  { id: 'c2', name: 'Care', level: 'CATEGORY', parent_id: 's2' },
  { id: 'u1', name: 'Badminton', level: 'SUB', parent_id: 'c1' },
];
const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

describe('category cascade', () => {
  it('offers each level only under the chosen parent', () => {
    expect(ids(superCategories(TREE))).toEqual(['s1', 's2']);
    expect(ids(categoriesUnder(TREE, 's1'))).toEqual(['c1']);
    expect(categoriesUnder(TREE, '')).toEqual([]);
    expect(ids(subsUnder(TREE, 'c1'))).toEqual(['u1']);
    expect(subsUnder(TREE, '')).toEqual([]);
  });

  it('reads the whole path back from the deepest id', () => {
    expect(categoryPath(TREE, 'u1')).toEqual({ SUPER: 's1', CATEGORY: 'c1', SUB: 'u1' });
    expect(categoryPath(TREE, 'c2')).toEqual({ SUPER: 's2', CATEGORY: 'c2', SUB: '' });
    expect(categoryPath(TREE, 'nope')).toEqual({ SUPER: '', CATEGORY: '', SUB: '' });
  });

  it('ignores an unknown level and stops on a looping tree', () => {
    const loop = [
      { id: 'a', name: 'A', level: 'OTHER', parent_id: 'b' },
      { id: 'b', name: 'B', level: 'SUB', parent_id: 'a' },
    ];
    expect(categoryPath(loop, 'a')).toEqual({ SUPER: '', CATEGORY: '', SUB: 'b' });
  });

  it('describes the three rows, with "All" falling back to the level above', () => {
    const [superRow, categoryRow, subRow] = cascadeRows(TREE, 'u1');
    expect(superRow).toMatchObject({ level: 'SUPER', value: 's1', selectedName: 'For You', allId: '' });
    expect(categoryRow).toMatchObject({ value: 'c1', selectedName: 'Sports', allId: 's1' });
    expect(subRow).toMatchObject({ value: 'u1', selectedName: 'Badminton', allId: 'c1' });

    const [, emptyCategory, emptySub] = cascadeRows(TREE, '');
    expect(emptyCategory).toMatchObject({ options: [], value: '', selectedName: null, allId: '' });
    expect(emptySub.options).toEqual([]);
  });

  it('labels each row, and says what to choose first while a level is locked', () => {
    expect(cascadeRows(TREE, '').map((r) => [r.labelKey, r.hintKey])).toEqual([
      ['mweb.common.superCategory', null],
      ['mweb.common.category', 'mweb.search.chooseSuperFirst'],
      ['mweb.saved.subCategory', 'mweb.search.chooseCategoryFirst'],
    ]);
    expect(cascadeRows(TREE, 'u1').map((r) => r.hintKey)).toEqual([null, null, null]);
  });
});
