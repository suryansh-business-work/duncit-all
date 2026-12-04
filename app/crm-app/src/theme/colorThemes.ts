import {
  colorThemeDefaults,
  colorThemes,
  type ColorTheme,
  type ThemeAccent,
} from '@duncit/auth-tokens';
import { colorThemeAccent } from '@duncit/utils';

/**
 * The colour themes of Settings › Appearance, read from the same catalogue the
 * member app and mWeb paint from. The CRM keeps the portal's console surfaces;
 * a theme changes its accent — the app bar, buttons, links and the active tab.
 */
const THEMES: Readonly<Record<string, ColorTheme>> = colorThemes;

/** Every theme id, in catalogue order. */
export const CRM_THEME_IDS: readonly string[] = Object.keys(THEMES);

/** The theme the app opens on until somebody picks one. */
export const DEFAULT_CRM_THEME = colorThemeDefaults.theme;

/**
 * A theme's accent steps for a mode (the dark-mode fill in dark); an unknown id
 * paints the default theme. The CRM portal resolves it the same way.
 */
export const accentOf = (id: string, mode: 'light' | 'dark' = 'light'): ThemeAccent =>
  colorThemeAccent(THEMES, id, DEFAULT_CRM_THEME, mode);

/** The Tamagui sub-theme name for a mode and theme: `dark_ocean`. */
export const crmThemeName = (mode: 'light' | 'dark', id: string) => `${mode}_${id}`;

/**
 * The mode and theme a Tamagui theme name stands for. `dark_ocean` is Ocean in
 * dark; a bare `dark` or `light` is the default theme.
 */
export function parseCrmThemeName(name: string): { mode: 'light' | 'dark'; id: string } {
  const [mode, id] = name.split('_');
  return {
    mode: mode === 'dark' ? 'dark' : 'light',
    id: id && THEMES[id] ? id : DEFAULT_CRM_THEME,
  };
}
