import { colorThemeDefaults, colorThemes, type ColorTheme } from '@duncit/auth-tokens';
import { colorThemeAccent } from '@duncit/utils';
import type { PortalColorThemes } from '@duncit/theme';

const THEMES: Readonly<Record<string, ColorTheme>> = colorThemes;

/**
 * The header's Appearance menu: the nine colour themes the Duncit CRM app
 * offers in Settings › Appearance, resolved to an accent the same way the app
 * does (the dark-mode fill in dark). Kept per browser, Violet until picked.
 */
export const CRM_COLOR_THEMES: PortalColorThemes = {
  ids: Object.keys(THEMES),
  defaultId: colorThemeDefaults.theme,
  storageKey: 'crm_color_theme',
  accentFor: (id, mode) => colorThemeAccent(THEMES, id, colorThemeDefaults.theme, mode),
};
