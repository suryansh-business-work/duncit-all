import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { PaletteMode } from '@mui/material';
import { ThemeProvider, CssBaseline } from '@mui/material';
import { logs } from '@duncit/logs';
import { OccasionLayer } from '@duncit/ui';
import { colorThemeDefaults, colorThemes } from '@duncit/auth-tokens';
import { colorThemePalettes, occasionColorMode, occasionPalettes, type ColorModePreference } from '@duncit/utils';
import { buildTheme } from './theme';
import { useThemeTokens } from './hooks/useThemeTokens';
import { useOccasionLive } from './hooks/useOccasionLive';
import { useColorThemeChoice } from './hooks/useColorThemeChoice';

interface ColorModeContextValue {
  /** The mode on screen — the viewer's choice, unless a festive look pins one. */
  mode: PaletteMode;
  /** What the viewer picked: light, dark, or follow the device. */
  preference: ColorModePreference;
  /** The colour theme on screen (a `@duncit/auth-tokens` `colorThemes` id). */
  themeId: string;
  /** The themes Sidebar → Appearance offers, in catalogue order. */
  themeIds: string[];
  /** A festive look pins the mode right now (Halloween is a night): the toggles have nothing to change. */
  locked: boolean;
  toggle: () => void;
  set: (mode: PaletteMode) => void;
  setPreference: (preference: ColorModePreference) => void;
  setTheme: (id: string) => void;
}

const ColorModeContext = createContext<ColorModeContextValue>({
  mode: colorThemeDefaults.mode,
  preference: colorThemeDefaults.mode,
  themeId: colorThemeDefaults.theme,
  themeIds: Object.keys(colorThemes),
  locked: false,
  toggle: () => undefined,
  set: () => undefined,
  setPreference: () => undefined,
  setTheme: () => undefined,
});

/** Clears mWeb's bottom navigation, so the celebration's pause button never sits on a tab. */
const PAUSE_ABOVE_NAV_PX = 88;

const logOccasionError = (error: unknown, where: string) => logs.mWeb.warn('occasion', where, { error });

export function ColorModeProvider({ children }: Readonly<{ children: ReactNode }>) {
  const choice = useColorThemeChoice();
  const occasion = useOccasionLive();
  const shown = occasionColorMode(choice.scheme, occasion);

  const value = useMemo<ColorModeContextValue>(
    () => ({
      mode: shown,
      preference: choice.preference,
      themeId: choice.themeId,
      themeIds: choice.themeIds,
      locked: occasion?.color_mode === 'LIGHT' || occasion?.color_mode === 'DARK',
      // The old one-tap switch flips what is on screen into a fixed mode.
      toggle: () => choice.setPreference(choice.scheme === 'light' ? 'dark' : 'light'),
      set: (m) => choice.setPreference(m),
      setPreference: choice.setPreference,
      setTheme: choice.setTheme,
    }),
    [shown, occasion, choice],
  );

  // The chosen colour theme, then Branding → Theme tokens, then the festive look's own tokens.
  const themePalettes = useMemo(
    () => colorThemePalettes(colorThemes, choice.themeId, colorThemeDefaults.theme),
    [choice.themeId],
  );
  const tokens = useThemeTokens(themePalettes);
  const palettes = useMemo(() => occasionPalettes(tokens, occasion), [tokens, occasion]);
  const theme = useMemo(() => buildTheme(shown, palettes[shown]), [shown, palettes]);

  return (
    <ColorModeContext.Provider value={value}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
        {occasion ? <OccasionLayer design={occasion} bottomOffset={PAUSE_ABOVE_NAV_PX} onError={logOccasionError} /> : null}
      </ThemeProvider>
    </ColorModeContext.Provider>
  );
}

export const useColorMode = () => useContext(ColorModeContext);
