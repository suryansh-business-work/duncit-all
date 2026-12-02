import { colorThemes } from '@duncit/auth-tokens';

import {
  CRM_THEME_IDS,
  DEFAULT_CRM_THEME,
  accentOf,
  crmThemeName,
  parseCrmThemeName,
} from '../colorThemes';

describe('CRM colour themes', () => {
  it('offers the same nine themes as the member app, Violet first', () => {
    expect(CRM_THEME_IDS).toEqual(Object.keys(colorThemes));
    expect(DEFAULT_CRM_THEME).toBe('violet');
  });

  it("takes a theme's light accent in light mode", () => {
    expect(accentOf('ocean')).toEqual(colorThemes.ocean.accent);
    expect(accentOf('ocean', 'light')).toEqual(colorThemes.ocean.accent);
  });

  it("takes the theme's dark-mode fill in dark mode", () => {
    expect(accentOf('indigo', 'dark')).toEqual({
      light: colorThemes.indigo.accent.light,
      main: colorThemes.indigo.dark.primary,
      hover: colorThemes.indigo.dark.primaryHover,
      active: colorThemes.indigo.dark.primaryActive,
    });
  });

  it('paints the default theme for an id the catalogue does not have', () => {
    expect(accentOf('rose')).toEqual(colorThemes.violet.accent);
    expect(accentOf('rose', 'dark').main).toBe(colorThemes.violet.dark.primary);
  });

  it('names and reads back the Tamagui sub-theme', () => {
    expect(crmThemeName('dark', 'ocean')).toBe('dark_ocean');
    expect(parseCrmThemeName('dark_ocean')).toEqual({ mode: 'dark', id: 'ocean' });
    expect(parseCrmThemeName('light')).toEqual({ mode: 'light', id: 'violet' });
    expect(parseCrmThemeName('dark_rose')).toEqual({ mode: 'dark', id: 'violet' });
    expect(parseCrmThemeName('')).toEqual({ mode: 'light', id: 'violet' });
  });
});
