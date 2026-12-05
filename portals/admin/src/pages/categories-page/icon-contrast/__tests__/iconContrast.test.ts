import { describe, expect, it } from 'vitest';
import { colorThemes } from '@duncit/auth-tokens';
import {
  ICON_MIN_CONTRAST,
  averageIconColor,
  contrastGrounds,
  imageForState,
  isImageIcon,
  worstContrast,
} from '../iconContrast';

type Rgba = [number, number, number, number];

/** A square RGBA bitmap where `paint(x, y)` gives each pixel. */
function bitmap(size: number, paint: (x: number, y: number) => Rgba): number[] {
  const out: number[] = [];
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) out.push(...paint(x, y));
  return out;
}

const THEME_COUNT = Object.keys(colorThemes).length;

describe('averageIconColor', () => {
  it('averages the visible pixels', () => {
    const half = bitmap(4, (x) => (x < 2 ? [255, 0, 0, 255] : [0, 0, 255, 255]));
    expect(averageIconColor(half, 4)).toBe('#800080');
  });

  it('is null when nothing is visible', () => {
    expect(averageIconColor(bitmap(4, () => [255, 255, 255, 0]), 4)).toBeNull();
  });

  it('counts a pixel from half opacity up and ignores fainter ones', () => {
    const faint = bitmap(2, (x) => (x === 0 ? [0, 0, 0, 127] : [255, 255, 255, 128]));
    expect(averageIconColor(faint, 2)).toBe('#ffffff');
  });

  it('ignores the corners the round tile crops away', () => {
    const size = 8;
    const corner = (v: number) => v === 0 || v === size - 1;
    const pixels = bitmap(size, (x, y) => (corner(x) && corner(y) ? [255, 0, 0, 255] : [0, 0, 0, 255]));
    expect(averageIconColor(pixels, size)).toBe('#000000');
  });
});

describe('contrastGrounds', () => {
  it('measures every colour theme by default: the surface in each mode and the primary fill in both', () => {
    const grounds = contrastGrounds();
    expect(grounds.light).toHaveLength(THEME_COUNT);
    expect(grounds.dark).toHaveLength(THEME_COUNT);
    expect(grounds.selected).toHaveLength(THEME_COUNT * 2);
    expect(grounds.light).toContainEqual({ theme: 'violet', color: colorThemes.violet.light.surface });
    expect(grounds.dark).toContainEqual({ theme: 'ocean', color: colorThemes.ocean.dark.surface });
    expect(grounds.selected).toEqual(
      expect.arrayContaining([
        { theme: 'indigo', color: colorThemes.indigo.light.primary },
        { theme: 'indigo', color: colorThemes.indigo.dark.primary },
      ]),
    );
  });

  it('measures only the themes the admin offers, plus the default one', () => {
    const themes = new Set(contrastGrounds({ enabled_color_themes: ['ocean'] }).light.map((g) => g.theme));
    expect([...themes].sort()).toEqual(['ocean', 'violet']);
  });

  it('uses the server tile colours when Branding is set to Server, and skips ones it cannot measure', () => {
    const grounds = contrastGrounds({
      theme_token_source: 'SERVER',
      enabled_color_themes: ['violet'],
      theme_tokens_light: { surface: '#000000', primary: 'rgba(0,0,0,0.5)' },
      theme_tokens_dark: { surface: '' },
    });
    expect(grounds.light).toEqual([{ theme: 'violet', color: '#000000' }]);
    expect(grounds.dark).toEqual([{ theme: 'violet', color: colorThemes.violet.dark.surface }]);
    expect(grounds.selected).toEqual([{ theme: 'violet', color: colorThemes.violet.dark.primary }]);
  });

  it('keeps the bundled colours while Branding is set to Local', () => {
    const grounds = contrastGrounds({
      theme_token_source: 'LOCAL',
      enabled_color_themes: ['violet'],
      theme_tokens_light: { surface: '#000000' },
    });
    expect(grounds.light).toEqual([{ theme: 'violet', color: colorThemes.violet.light.surface }]);
  });
});

describe('worstContrast', () => {
  const grounds = [
    { theme: 'violet', color: '#000000' },
    { theme: 'ocean', color: '#ffffff' },
  ];

  it('reports the lowest ratio and the theme it happens on', () => {
    expect(worstContrast('#ffffff', grounds)).toEqual({ ratio: 1, theme: 'ocean', ground: '#ffffff', pass: false });
  });

  it('passes at the 3:1 icon minimum', () => {
    const result = worstContrast('#000000', [{ theme: 'teal', color: '#ffffff' }]);
    expect(result?.ratio).toBe(21);
    expect(result?.pass).toBe(true);
    // On white, grey #949494 sits just above 3:1 and #959595 just below it.
    expect(worstContrast('#949494', [{ theme: 'teal', color: '#ffffff' }])?.pass).toBe(true);
    const below = worstContrast('#959595', [{ theme: 'teal', color: '#ffffff' }]);
    expect(below?.ratio).toBeLessThan(ICON_MIN_CONTRAST);
    expect(below?.pass).toBe(false);
  });

  it('is null with nothing to measure against', () => {
    expect(worstContrast('#000000', [])).toBeNull();
  });
});

describe('imageForState', () => {
  it('shows the light image on the light tile and the dark one elsewhere', () => {
    expect(imageForState('light', 'l.png', 'd.png')).toBe('l.png');
    expect(imageForState('dark', 'l.png', 'd.png')).toBe('d.png');
    expect(imageForState('selected', 'l.png', 'd.png')).toBe('d.png');
  });

  it('falls back to the light image when there is no dark one', () => {
    expect(imageForState('selected', 'l.png', '')).toBe('l.png');
  });
});

describe('isImageIcon', () => {
  it.each(['https://cdn/x.png', 'http://cdn/x.png', '/uploads/x.png', 'data:image/png;base64,AA'])('%s is an image', (value) => {
    expect(isImageIcon(value)).toBe(true);
  });

  it.each(['', 'SportsSoccer', '🎾'])('%s is not an image', (value) => {
    expect(isImageIcon(value)).toBe(false);
  });
});
