import { useEffect, useMemo, useState } from 'react';
import type { AccentColors, ColorMode } from './types';

/** What a person picks: a fixed mode, or follow the device. */
export type ColorModePreference = ColorMode | 'system';

/**
 * A portal that lets people pick a colour theme (the CRM portal, in step with
 * the CRM app): the theme ids, the default, how a theme and mode become an
 * accent, and where the pick is kept. Portals without it keep their own accent.
 */
export interface PortalColorThemes {
  ids: readonly string[];
  defaultId: string;
  accentFor: (id: string, mode: ColorMode) => AccentColors;
  storageKey: string;
}

export interface ColorModeState {
  /** The mode on screen. */
  mode: ColorMode;
  preference: ColorModePreference;
  /** The theme on screen, or null for a portal without colour themes. */
  colorTheme: string | null;
  /** The themes offered; empty for a portal without colour themes. */
  colorThemeIds: readonly string[];
  /** Each offered theme's fill in the mode on screen, for its swatch. */
  colorThemeColors: Readonly<Record<string, string>>;
  accent: AccentColors;
  toggle: () => void;
  set: (mode: ColorMode) => void;
  setPreference: (preference: ColorModePreference) => void;
  setColorTheme: (id: string) => void;
}

const DARK_QUERY = '(prefers-color-scheme: dark)';

const read = (key: string): string | null =>
  /* v8 ignore next -- SSR guard, unreachable in the browser */
  globalThis.window === undefined ? null : localStorage.getItem(key);

const isPreference = (value: string | null): value is ColorModePreference =>
  value === 'light' || value === 'dark' || value === 'system';

const deviceDark = () => Boolean(globalThis.matchMedia?.(DARK_QUERY).matches);

/**
 * The persisted mode — light, dark or "system", which follows the device and
 * changes with it — and, for a portal that offers them, the colour theme.
 */
export function useColorModeState(
  storageKey: string,
  defaultMode: ColorMode,
  fixedAccent: AccentColors,
  colorThemes?: PortalColorThemes,
): ColorModeState {
  const [preference, setPreferenceState] = useState<ColorModePreference>(() => {
    const saved = read(storageKey);
    return isPreference(saved) ? saved : defaultMode;
  });
  const [savedTheme, setSavedTheme] = useState<string | null>(() => (colorThemes ? read(colorThemes.storageKey) : null));
  const [dark, setDark] = useState(deviceDark);

  useEffect(() => {
    const query = globalThis.matchMedia?.(DARK_QUERY);
    if (!query) return undefined;
    const onChange = (event: MediaQueryListEvent) => setDark(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  let mode: ColorMode = preference === 'dark' ? 'dark' : 'light';
  if (preference === 'system') mode = dark ? 'dark' : 'light';
  let colorTheme: string | null = null;
  if (colorThemes) colorTheme = savedTheme && colorThemes.ids.includes(savedTheme) ? savedTheme : colorThemes.defaultId;
  const colorThemeColors = useMemo(
    () => (colorThemes ? Object.fromEntries(colorThemes.ids.map((id) => [id, colorThemes.accentFor(id, mode).main])) : {}),
    [colorThemes, mode],
  );
  // Memoised: a dark-mode accent is a fresh object, and a new one rebuilds the MUI theme.
  const accent = useMemo(
    () => (colorThemes && colorTheme ? colorThemes.accentFor(colorTheme, mode) : fixedAccent),
    [colorThemes, colorTheme, mode, fixedAccent],
  );

  return useMemo<ColorModeState>(() => {
    const setPreference = (next: ColorModePreference) => {
      localStorage.setItem(storageKey, next);
      setPreferenceState(next);
    };
    return {
      mode,
      preference,
      colorTheme,
      colorThemeIds: colorThemes?.ids ?? [],
      colorThemeColors,
      accent,
      toggle: () => setPreference(mode === 'light' ? 'dark' : 'light'),
      set: setPreference,
      setPreference,
      setColorTheme: (id) => {
        if (!colorThemes) return;
        localStorage.setItem(colorThemes.storageKey, id);
        setSavedTheme(id);
      },
    };
  }, [mode, preference, colorTheme, colorThemes, colorThemeColors, accent, storageKey]);
}
