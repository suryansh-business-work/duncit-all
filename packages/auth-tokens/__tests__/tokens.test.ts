import { describe, expect, it } from 'vitest';
import raw from '../tokens.json';
import cjsTokens from '../tokens.cjs';
import esmTokens, {
  auth,
  brand,
  colorThemeDefaults,
  colorThemes,
  dark,
  light,
  neutral,
  layout,
  radii,
  semantic,
  spacing,
  surface,
  typography,
  dock,
  motion,
} from '../tokens.mjs';

describe('@duncit/auth-tokens ESM view (tokens.mjs)', () => {
  it('default export is the whole tokens.json data source', () => {
    expect(esmTokens).toEqual(raw);
  });

  it('re-exports every top-level group as a named export bound to the JSON', () => {
    expect(brand).toBe(raw.brand);
    expect(neutral).toBe(raw.neutral);
    expect(semantic).toBe(raw.semantic);
    expect(surface).toBe(raw.surface);
    expect(light).toBe(raw.light);
    expect(dark).toBe(raw.dark);
    expect(colorThemes).toBe(raw.colorThemes);
    expect(colorThemeDefaults).toBe(raw.colorThemeDefaults);
    expect(auth).toBe(raw.auth);
    expect(radii).toBe(raw.radii);
    expect(typography).toBe(raw.typography);
    expect(spacing).toBe(raw.spacing);
    expect(layout).toBe(raw.layout);
    expect(dock).toBe(raw.dock);
    expect(motion).toBe(raw.motion);
  });

  it('keeps the floating bar on the 8pt grid and its tabs big enough to hit', () => {
    expect([dock.inset % 8, dock.height % 8, dock.padding % 8, dock.gap % 4]).toEqual([0, 0, 0, 0]);
    expect(dock.height - dock.padding * 2).toBeGreaterThanOrEqual(layout.touchTargetAndroid);
    // A tab's glyph and name leave room inside the highlight, so neither touches its edge.
    expect(dock.height - dock.padding * 2 - (dock.iconBox + dock.labelLine)).toBeGreaterThanOrEqual(8);
  });

  it('keeps movement short: nothing takes longer than 400ms', () => {
    expect(Math.max(motion.press, motion.fast, motion.base, motion.slide)).toBeLessThanOrEqual(400);
    expect(motion.standard).toHaveLength(4);
    expect(motion.spring).toHaveLength(4);
    expect(motion.depthScale).toBeGreaterThanOrEqual(0.9);
    expect(motion.depthFade).toBeLessThan(1);
  });

  it('holds the Studio layout rules: an 8pt grid, 56 menu rows, 36 chips 8 apart, a 12 font floor', () => {
    expect([spacing.xs, spacing.sm, spacing.md, spacing.lg, spacing.xl, spacing.xxl]).toEqual([4, 8, 12, 16, 24, 32]);
    expect(spacing).toMatchObject({ screen: 15, card: 16, cardGap: 12, sectionGap: 24, labelField: 8, fieldField: 16 });
    expect(layout).toEqual({ menuRowMinHeight: 56, touchTargetIos: 44, touchTargetAndroid: 48, chipHeight: 36, chipGap: 8, compactWidth: 400 });
    expect(typography.size).toEqual({ title: 20, sectionHeader: 13, body: 15, hint: 13, min: 12 });
    // No size drops under the floor.
    expect(Math.min(...Object.values(typography.size))).toBe(typography.size.min);
  });

  it('exposes concrete token values (spot-check across scales and modes)', () => {
    expect(brand[500]).toBe('#ff5757');
    expect(light.onPrimary).toBe('#ffffff');
    expect(dark.bg).toBe('#141118');
    expect(radii.pill).toBe(999);
    // The corner every photo takes: the smallest step there is.
    expect(radii.xs).toBe(4);
    expect(Math.min(...Object.values(radii))).toBe(radii.xs);
    expect(auth.avatars).toHaveLength(3);
    expect(typography.weight.bold).toBe(700);
  });

  it('splits the CTA fill, the theme text colour and the decorative brand red (WCAG AA)', () => {
    expect(light.primary).toBe('#693bba');
    expect(light.primaryHover).toBe('#5e35a7');
    expect(light.primaryActive).toBe('#532f93');
    expect(light.accent).toBe('#5527a5');
    expect(dark.accent).toBe('#a981ef');
    expect(dark.onAccent).toBe('#141118');
    expect(light.brand).toBe('#f82c2e');
    expect(dark.brand).toBe('#f82c2e');
  });

  it('keeps mode-aware status colours beside the mode-less semantic group', () => {
    expect(semantic.error).toBe('#dc2626');
    expect(light.error).toBe('#c62828');
    expect(dark.error).toBe('#f87171');
    expect(light.onSemantic).toBe('#ffffff');
    expect(dark.onSemantic).toBe('#141118');
  });

  it('gives both modes the same keys, so a theme can swap the object', () => {
    expect(Object.keys(dark).sort((a, b) => a.localeCompare(b))).toEqual(
      Object.keys(light).sort((a, b) => a.localeCompare(b))
    );
  });
});

describe('the auth field height (auth.fieldHeight)', () => {
  it('is a full touch target and no taller than the large button row', () => {
    expect(auth.fieldHeight).toBeGreaterThanOrEqual(44);
    expect(auth.fieldHeight).toBeLessThanOrEqual(52);
  });
});

describe('the login landing fit and hero scrim (auth.fit, auth.hero.scrim)', () => {
  const { fit, hero } = auth;

  it('leaves part of the landing free to scale — a design that is all fixed could never fit', () => {
    expect(fit.fixedHeight).toBeGreaterThan(0);
    expect(fit.fixedHeight).toBeLessThan(fit.designHeight);
  });

  it('scales within a readable range that never grows past the design', () => {
    expect(fit.minScale).toBeGreaterThan(0);
    expect(fit.minScale).toBeLessThanOrEqual(fit.maxScale);
    expect(fit.maxScale).toBeLessThanOrEqual(1);
  });

  it('keeps every text floor at or under its design size, and at a readable size', () => {
    expect(fit.titleMinSize).toBeLessThanOrEqual(fit.titleSize);
    expect(fit.subtitleMinSize).toBeLessThanOrEqual(fit.subtitleSize);
    expect(fit.subtitleMinSize).toBeGreaterThanOrEqual(12);
    // A heading stays bigger than the line under it at every scale.
    expect(fit.titleMinSize).toBeGreaterThan(fit.subtitleSize);
  });

  it('sizes the logo, the hero room and the rhythm in whole pixels, and a provider mark inside its button', () => {
    for (const size of [fit.designHeight, fit.fixedHeight, fit.heroRoom, fit.logoSize, fit.gap]) {
      expect(Number.isInteger(size)).toBe(true);
      expect(size).toBeGreaterThan(0);
    }
    expect(fit.socialIconRatio).toBeGreaterThan(0);
    expect(fit.socialIconRatio).toBeLessThan(1);
  });

  it('fades the scrim from clear to the dark ground at 90%, one colour throughout', () => {
    const rgba = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/;
    const clear = rgba.exec(hero.scrim.clear);
    const ground = rgba.exec(hero.scrim.ground);
    expect(clear?.[4]).toBe('0');
    expect(ground?.[4]).toBe('0.9');
    expect(clear?.slice(1, 4)).toEqual(ground?.slice(1, 4));
  });
});

describe('the colour themes (colorThemes, colorThemeDefaults)', () => {
  const ids = Object.keys(colorThemes) as (keyof typeof colorThemes)[];

  it('offers nine themes, Violet first, and no rose', () => {
    expect(ids).toEqual(['violet', 'duncitRed', 'coral', 'saffron', 'emerald', 'teal', 'ocean', 'indigo', 'berry']);
    expect(ids).not.toContain('rose');
  });

  it('opens on Violet in dark mode, and the base palettes ARE that default', () => {
    expect(colorThemeDefaults).toEqual({ theme: 'violet', mode: 'dark' });
    expect(light).toEqual(colorThemes.violet.light);
    expect(dark).toEqual(colorThemes.violet.dark);
  });

  it('gives every theme and mode the base palette keys, so a theme swaps in without a missing colour', () => {
    const keys = Object.keys(light).sort((a, b) => a.localeCompare(b));
    for (const id of ids) {
      for (const mode of ['light', 'dark'] as const) {
        const palette = colorThemes[id][mode];
        expect(Object.keys(palette).sort((a, b) => a.localeCompare(b))).toEqual(keys);
        for (const value of Object.values(palette)) {
          expect(value).toMatch(/^(#[\da-f]{6}|rgba\([\d., ]+\))$/i);
        }
      }
    }
  });

  it('keeps the brand red and white CTA text in every theme', () => {
    for (const theme of Object.values(colorThemes)) {
      expect(theme.light.brand).toBe('#f82c2e');
      expect(theme.dark.brand).toBe('#f82c2e');
      expect(theme.light.onPrimary).toBe('#ffffff');
      expect(theme.dark.onPrimary).toBe('#ffffff');
    }
  });

  it("hands console-styled apps the light palette's CTA steps as the accent", () => {
    for (const theme of Object.values(colorThemes)) {
      expect(theme.accent.main).toBe(theme.light.primary);
      expect(theme.accent.hover).toBe(theme.light.primaryHover);
      expect(theme.accent.active).toBe(theme.light.primaryActive);
      expect(theme.accent.light).toMatch(/^#[\da-f]{6}$/i);
    }
  });
});

describe('@duncit/auth-tokens CJS view (tokens.cjs)', () => {
  it('exports the identical tokens.json data source', () => {
    expect(cjsTokens).toEqual(raw);
  });

  it('agrees with the ESM default export (dual-format parity)', () => {
    expect(cjsTokens).toEqual(esmTokens);
  });
});
