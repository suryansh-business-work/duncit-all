import { useCallback, useEffect, useMemo, useState } from 'react';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { colorThemeDefaults, colorThemes } from '@duncit/auth-tokens';
import {
  availableColorThemes,
  resolveColorModePreference,
  resolveColorScheme,
  resolveColorThemeId,
  type ColorModePreference,
  type ColorScheme,
  type ColorThemeBranding,
} from '@duncit/utils';

/**
 * Its own document, not part of the theme-token query: an older server that has
 * no colour-theme fields fails only this one, and the app keeps its tokens.
 */
export const COLOR_THEME_BRANDING = gql`
  query ColorThemeBranding {
    branding {
      default_color_theme
      default_color_mode
      enabled_color_themes
    }
  }
`;

export const COLOR_MODE_KEY = 'mweb_color_mode';
export const COLOR_THEME_KEY = 'mweb_color_theme';

const CATALOGUE = Object.keys(colorThemes);
const DARK_QUERY = '(prefers-color-scheme: dark)';

const readStored = (key: string): string | null =>
  globalThis.window === undefined ? null : globalThis.localStorage.getItem(key);

const deviceIsDark = () => Boolean(globalThis.matchMedia?.(DARK_QUERY).matches);

export interface ColorThemeChoice {
  /** The mode to paint before a festive look has its say. */
  scheme: ColorScheme;
  preference: ColorModePreference;
  themeId: string;
  /** The themes the picker offers, in catalogue order. */
  themeIds: string[];
  setPreference: (preference: ColorModePreference) => void;
  setTheme: (id: string) => void;
}

/**
 * Sidebar → Appearance on mWeb: the saved mode and colour theme, falling back to
 * Admin → Branding's defaults and then the bundled ones (Violet, dark). "System"
 * follows the device and changes with it. Native twin: stores/theme.store.
 */
export function useColorThemeChoice(): ColorThemeChoice {
  const { data } = useQuery<{ branding: ColorThemeBranding }>(COLOR_THEME_BRANDING, { fetchPolicy: 'cache-first' });
  const branding = data?.branding;
  const [savedMode, setSavedMode] = useState<string | null>(() => readStored(COLOR_MODE_KEY));
  const [savedTheme, setSavedTheme] = useState<string | null>(() => readStored(COLOR_THEME_KEY));
  const [dark, setDark] = useState<boolean>(deviceIsDark);

  useEffect(() => {
    const query = globalThis.matchMedia?.(DARK_QUERY);
    if (!query) return undefined;
    const onChange = (event: MediaQueryListEvent) => setDark(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const preference = resolveColorModePreference(savedMode, colorThemeDefaults.mode, branding);
  const themeId = resolveColorThemeId(savedTheme, CATALOGUE, colorThemeDefaults.theme, branding);
  const themeIds = useMemo(() => availableColorThemes(CATALOGUE, colorThemeDefaults.theme, branding), [branding]);

  const setPreference = useCallback((next: ColorModePreference) => {
    globalThis.localStorage.setItem(COLOR_MODE_KEY, next);
    setSavedMode(next);
  }, []);

  const setTheme = useCallback((id: string) => {
    globalThis.localStorage.setItem(COLOR_THEME_KEY, id);
    setSavedTheme(id);
  }, []);

  const scheme = resolveColorScheme(preference, dark ? 'dark' : 'light');
  return useMemo(
    () => ({ scheme, preference, themeId, themeIds, setPreference, setTheme }),
    [scheme, preference, themeId, themeIds, setPreference, setTheme],
  );
}
