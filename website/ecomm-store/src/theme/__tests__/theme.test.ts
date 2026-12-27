import { describe, expect, it } from 'vitest';

import { DEFAULT_PREFERENCES } from '../../lib/preferences';
import { buildStoreTheme } from '../storeTheme';
import { STORE_PALETTES, storeCssVars, tintAt, type StorePalette } from '../tokens';

/** WCAG relative luminance contrast of two #RRGGBB colours. */
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

describe.each(Object.entries(STORE_PALETTES))('the %s palette', (_mode, palette: StorePalette) => {
  const fills = [palette.page, palette.surface, palette.brandTint, ...palette.tints];

  it('keeps every text ink readable on every fill it sits on', () => {
    for (const fill of fills) {
      for (const ink of [palette.ink, palette.muted, palette.subtle, palette.ctaInk]) expect(contrast(ink, fill)).toBeGreaterThanOrEqual(4.5);
    }
    for (const fill of [palette.cta, palette.ctaHover, palette.ctaActive, palette.navBar, palette.brand]) expect(contrast(palette.onBrand, fill)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.muted, palette.heroFrom)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.ink, palette.heroTo)).toBeGreaterThanOrEqual(4.5);
  });

  it('draws the edge of a field at 3:1 or more', () => {
    for (const fill of [palette.page, palette.surface, palette.brandTint]) expect(contrast(palette.inputBorder, fill)).toBeGreaterThanOrEqual(3);
  });

  it('is flat: no shadows and no two-colour fill', () => {
    expect(palette.shadow).toBe('none');
    expect(palette.heroFrom).toBe(palette.heroTo);
  });
});

describe('the store’s theme', () => {
  it('opens in the cream look unless the shopper chose another', () => {
    expect(DEFAULT_PREFERENCES.color).toBe('light');
    expect(buildStoreTheme('light').palette.background.default).toBe(STORE_PALETTES.light.page);
    expect(buildStoreTheme('dark').palette.background.default).toBe(STORE_PALETTES.dark.page);
  });

  it('swaps every face for the device’s own when a plain font is asked for', () => {
    const plain = buildStoreTheme('light', undefined, { textScale: 1.25, underlineLinks: true, reduceMotion: true, readableFont: true });
    expect(plain.typography.h1.fontFamily).not.toContain('Gabarito');
    expect(plain.typography.fontFamily).not.toContain('Figtree');
    expect(buildStoreTheme('light').typography.h1.fontFamily).toContain('Gabarito');
    expect(plain.components?.MuiLink?.defaultProps?.underline).toBe('always');
    const css = plain.components?.MuiCssBaseline?.styleOverrides as Record<string, Record<string, string>>;
    expect(css.html.fontSize).toBe('125%');
    expect(css.a.textDecoration).toContain('underline');
  });

  it('hands every colour to the page as a variable, filling in the tints a look left out', () => {
    const vars = storeCssVars({ ...STORE_PALETTES.light, tints: ['#111111', '#222222'] });
    expect(vars['--store-page']).toBe('#FBF6EC');
    expect([0, 1, 2].map((n) => vars[`--store-tint-${n}`])).toEqual(['#111111', '#222222', '#111111']);
    expect(storeCssVars({ ...STORE_PALETTES.light, tints: [] })['--store-tint-0']).toBe(STORE_PALETTES.light.tints[0]);
    expect(tintAt(6)).toBe('var(--store-tint-1)');
  });
});
