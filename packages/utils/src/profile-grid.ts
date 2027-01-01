/** Tile shapes (width / height) of the profile's two post columns, repeated down each. */
const COLUMN_RATIOS: readonly (readonly number[])[] = [
  [0.79, 1.02, 0.79],
  [1.02, 0.74, 0.93],
];

export interface ProfilePostTile<T> {
  post: T;
  /** Width / height of the tile. */
  ratio: number;
}

/**
 * Splits a profile's posts into the two staggered columns of its grid, newest
 * first reading left to right. Shared by mWeb and the native app, so a profile
 * looks the same on both.
 */
export function profilePostColumns<T>(posts: readonly T[]): ProfilePostTile<T>[][] {
  return COLUMN_RATIOS.map((ratios, column) =>
    posts
      .filter((_, index) => index % COLUMN_RATIOS.length === column)
      // The modulo keeps the index inside the shapes, so there is always one.
      .map((post, row) => ({ post, ratio: ratios[row % ratios.length] as number })),
  );
}
