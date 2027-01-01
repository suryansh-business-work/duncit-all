import { describe, expect, it } from 'vitest';

import { profilePostColumns } from '../src/profile-grid';

const ids = (column: { post: number }[]) => column.map((tile) => tile.post);

describe('profilePostColumns', () => {
  it('reads left to right across two columns, keeping the order', () => {
    const [left, right] = profilePostColumns([1, 2, 3, 4, 5]);
    expect(ids(left)).toEqual([1, 3, 5]);
    expect(ids(right)).toEqual([2, 4]);
  });

  it('staggers the columns and repeats the shapes further down', () => {
    const [left, right] = profilePostColumns([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(left.map((tile) => tile.ratio)).toEqual([0.79, 1.02, 0.79, 0.79]);
    expect(right.map((tile) => tile.ratio)).toEqual([1.02, 0.74, 0.93, 1.02]);
  });

  it('gives two empty columns for a profile with no posts', () => {
    expect(profilePostColumns([])).toEqual([[], []]);
  });
});
