import { describe, expect, it } from 'vitest';
import {
  availableColorThemes,
  colorThemeAccent,
  colorThemePalettes,
  defaultColorMode,
  defaultColorTheme,
  isColorModePreference,
  resolveColorModePreference,
  resolveColorScheme,
  resolveColorThemeId,
} from '../src/color-theme';

const CATALOGUE = ['violet', 'duncitRed', 'ocean', 'emerald'] as const;
const FALLBACK = 'violet';

describe('isColorModePreference', () => {
  it('accepts the three modes and nothing else', () => {
    expect(isColorModePreference('light')).toBe(true);
    expect(isColorModePreference('dark')).toBe(true);
    expect(isColorModePreference('system')).toBe(true);
    expect(isColorModePreference('DARK')).toBe(false);
    expect(isColorModePreference('')).toBe(false);
    expect(isColorModePreference(null)).toBe(false);
    expect(isColorModePreference(1)).toBe(false);
  });
});

describe('availableColorThemes', () => {
  it('offers the whole catalogue when the admin lists nothing', () => {
    expect(availableColorThemes(CATALOGUE, FALLBACK)).toEqual([...CATALOGUE]);
    expect(availableColorThemes(CATALOGUE, FALLBACK, { enabled_color_themes: [] })).toEqual([...CATALOGUE]);
    expect(availableColorThemes(CATALOGUE, FALLBACK, { enabled_color_themes: null })).toEqual([...CATALOGUE]);
  });

  it('keeps catalogue order, drops unknown ids and always keeps the bundled default', () => {
    expect(
      availableColorThemes(CATALOGUE, FALLBACK, { enabled_color_themes: ['emerald', 'rose', 'duncitRed'] }),
    ).toEqual(['violet', 'duncitRed', 'emerald']);
  });

  it('falls back to the whole catalogue when every listed id is unknown', () => {
    expect(availableColorThemes(CATALOGUE, FALLBACK, { enabled_color_themes: ['rose'] })).toEqual([...CATALOGUE]);
  });
});

describe('defaultColorTheme', () => {
  it('uses the admin pick when it is offered', () => {
    expect(defaultColorTheme(CATALOGUE, FALLBACK, { default_color_theme: ' ocean ' })).toBe('ocean');
  });

  it('keeps the bundled default for a blank, unknown or switched-off pick', () => {
    expect(defaultColorTheme(CATALOGUE, FALLBACK)).toBe('violet');
    expect(defaultColorTheme(CATALOGUE, FALLBACK, { default_color_theme: '' })).toBe('violet');
    expect(defaultColorTheme(CATALOGUE, FALLBACK, { default_color_theme: 'rose' })).toBe('violet');
    expect(
      defaultColorTheme(CATALOGUE, FALLBACK, { default_color_theme: 'ocean', enabled_color_themes: ['emerald'] }),
    ).toBe('violet');
  });
});

describe('defaultColorMode', () => {
  it('reads the admin enum case-insensitively', () => {
    expect(defaultColorMode('dark', { default_color_mode: 'LIGHT' })).toBe('light');
    expect(defaultColorMode('dark', { default_color_mode: 'SYSTEM' })).toBe('system');
    expect(defaultColorMode('light', { default_color_mode: 'Dark' })).toBe('dark');
  });

  it('keeps the bundled mode for a blank or unknown value', () => {
    expect(defaultColorMode('dark')).toBe('dark');
    expect(defaultColorMode('dark', { default_color_mode: '' })).toBe('dark');
    expect(defaultColorMode('dark', { default_color_mode: 'SEPIA' })).toBe('dark');
  });
});

describe('resolveColorThemeId', () => {
  it('keeps a saved theme that is still offered', () => {
    expect(resolveColorThemeId('ocean', CATALOGUE, FALLBACK)).toBe('ocean');
  });

  it('replaces a missing, removed or switched-off theme with the default', () => {
    expect(resolveColorThemeId(null, CATALOGUE, FALLBACK)).toBe('violet');
    expect(resolveColorThemeId(undefined, CATALOGUE, FALLBACK, { default_color_theme: 'emerald' })).toBe('emerald');
    expect(resolveColorThemeId('rose', CATALOGUE, FALLBACK)).toBe('violet');
    expect(
      resolveColorThemeId('ocean', CATALOGUE, FALLBACK, { enabled_color_themes: ['emerald'], default_color_theme: 'emerald' }),
    ).toBe('emerald');
  });
});

describe('resolveColorModePreference', () => {
  it('keeps a valid saved mode over the admin default', () => {
    expect(resolveColorModePreference('light', 'dark', { default_color_mode: 'DARK' })).toBe('light');
    expect(resolveColorModePreference('system', 'dark')).toBe('system');
  });

  it('uses the admin default, then the bundled one, when nothing valid is saved', () => {
    expect(resolveColorModePreference(null, 'dark', { default_color_mode: 'LIGHT' })).toBe('light');
    expect(resolveColorModePreference('bogus', 'dark')).toBe('dark');
  });
});

describe('resolveColorScheme', () => {
  it('paints a fixed mode as chosen whatever the device says', () => {
    expect(resolveColorScheme('dark', 'light')).toBe('dark');
    expect(resolveColorScheme('light', 'dark')).toBe('light');
  });

  it('follows the device on system, and light when the device says nothing', () => {
    expect(resolveColorScheme('system', 'dark')).toBe('dark');
    expect(resolveColorScheme('system', 'light')).toBe('light');
    expect(resolveColorScheme('system', null)).toBe('light');
    expect(resolveColorScheme('system')).toBe('light');
  });
});

describe('colorThemePalettes', () => {
  const themes = {
    violet: { light: { p: 'v-l' }, dark: { p: 'v-d' } },
    ocean: { light: { p: 'o-l' }, dark: { p: 'o-d' } },
  };

  it("returns the theme's light and dark palettes", () => {
    expect(colorThemePalettes(themes, 'ocean', 'violet')).toEqual({ light: { p: 'o-l' }, dark: { p: 'o-d' } });
  });

  it('falls back to the default theme for an unknown id', () => {
    expect(colorThemePalettes(themes, 'rose', 'violet')).toEqual({ light: { p: 'v-l' }, dark: { p: 'v-d' } });
  });

  it('throws when neither the id nor the fallback exists, instead of painting nothing', () => {
    expect(() => colorThemePalettes(themes, 'rose', 'teal')).toThrow(new RangeError('COLOR_THEME_MISSING:teal'));
  });
});

describe('colorThemeAccent', () => {
  const themes = {
    violet: {
      accent: { light: 'v-pale', main: 'v-main', hover: 'v-hover', active: 'v-active' },
      dark: { primary: 'v-dark', primaryHover: 'v-dark-hover', primaryActive: 'v-dark-active' },
    },
  };

  it("gives the theme's own accent in light mode", () => {
    expect(colorThemeAccent(themes, 'violet', 'violet')).toEqual(themes.violet.accent);
    expect(colorThemeAccent(themes, 'violet', 'violet', 'light')).toEqual(themes.violet.accent);
  });

  it("swaps in the dark-mode fill steps in dark mode, keeping the pale tint", () => {
    expect(colorThemeAccent(themes, 'violet', 'violet', 'dark')).toEqual({
      light: 'v-pale',
      main: 'v-dark',
      hover: 'v-dark-hover',
      active: 'v-dark-active',
    });
  });

  it('falls back to the default theme, and throws when even that is missing', () => {
    expect(colorThemeAccent(themes, 'rose', 'violet').main).toBe('v-main');
    expect(() => colorThemeAccent(themes, 'rose', 'teal')).toThrow(new RangeError('COLOR_THEME_MISSING:teal'));
  });
});
