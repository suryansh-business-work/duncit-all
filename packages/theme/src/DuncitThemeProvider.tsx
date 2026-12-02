import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { ThemeProvider, CssBaseline } from '@mui/material';
import { createDuncitTheme } from './createDuncitTheme';
import { tokens } from './tokens';
import type { ComponentExtend } from './components';
import type { AccentColors, ColorMode } from './types';
import { useColorModeState, type ColorModePreference, type ColorModeState, type PortalColorThemes } from './colorModeState';

const ColorModeContext = createContext<ColorModeState>({
  mode: 'light',
  preference: 'light',
  colorTheme: null,
  colorThemeIds: [],
  colorThemeColors: {},
  accent: tokens.defaultAccent,
  toggle: () => undefined,
  set: () => undefined,
  setPreference: () => undefined,
  setColorTheme: () => undefined,
});

interface Props {
  /** Portal brand accent; falls back to the Duncit default. Ignored when `colorThemes` is given. */
  accent?: AccentColors;
  /** localStorage key for persisting the chosen mode. */
  storageKey?: string;
  /** Mode used on first load when nothing is stored. */
  defaultMode?: ColorMode;
  /** Lets people pick a colour theme (and paints its accent) — the CRM portal. */
  colorThemes?: PortalColorThemes;
  /** Per-portal MUI component override needing its own dep (e.g. CRM's MuiDataGrid). */
  extend?: ComponentExtend;
  children: ReactNode;
}

/**
 * Drop-in theme provider for every Duncit console: builds the shared theme,
 * applies CssBaseline and exposes a persisted colour mode — light, dark or
 * follow the device — via `useColorMode`. Pass the portal's brand `accent` and a
 * unique `storageKey`; a portal offering colour themes passes `colorThemes`.
 */
export function DuncitThemeProvider({
  accent = tokens.defaultAccent,
  storageKey = 'duncit_color_mode',
  defaultMode = 'dark',
  colorThemes,
  extend,
  children,
}: Readonly<Props>) {
  const state = useColorModeState(storageKey, defaultMode, accent, colorThemes);
  const theme = useMemo(() => createDuncitTheme(state.mode, state.accent, extend), [state.mode, state.accent, extend]);

  return (
    <ColorModeContext.Provider value={state}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </ColorModeContext.Provider>
  );
}

export const useColorMode = () => useContext(ColorModeContext);
export type { ColorModePreference, PortalColorThemes };
