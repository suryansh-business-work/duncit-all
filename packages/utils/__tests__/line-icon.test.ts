import { describe, expect, it } from 'vitest';
import { isLineIcon } from '../src';

describe('isLineIcon', () => {
  it('knows the catalogue line icons by their folder', () => {
    expect(isLineIcon('https://ik.imagekit.io/x/production/categories/line_icons/games-v2.png')).toBe(true);
  });

  it.each(['https://ik.imagekit.io/x/production/categories/games.png', 'Palette', '', null, undefined])(
    'leaves %s as it is',
    (url) => {
      expect(isLineIcon(url)).toBe(false);
    },
  );
});
