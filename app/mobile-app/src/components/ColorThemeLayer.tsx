import { createContext, useState, type ReactNode } from 'react';
import { Theme } from 'tamagui';

import { useThemeStore } from '@/stores/theme.store';
import { BASE_SUB_THEME } from '../../tamagui.config';

/** The colour sub-theme on screen, for what has to re-apply it (ModalThemeScope). */
export const ColorSubThemeContext = createContext(BASE_SUB_THEME);

interface ColorThemeLayerProps {
  /** The mode on screen (a festive look may pin it). */
  mode: 'light' | 'dark';
  /** A festive look is painting: only `base` carries its colours. */
  festive?: boolean;
  children: ReactNode;
}

/**
 * The mode, then the colour theme picked in Sidebar → Appearance, as nested
 * Tamagui themes. Tamagui reads its config once, so a theme repaints by
 * switching to its registered sub-theme (`dark_ocean`) right away, with no
 * restart. Only a festive look keeps the theme the app opened with on `base`,
 * the launch palettes: `base` is built before a saved theme is read back, so
 * on its own it can still hold the default colours. Both levels always render,
 * so a switch repaints the tree without remounting it.
 */
export function ColorThemeLayer({
  mode,
  festive = false,
  children,
}: Readonly<ColorThemeLayerProps>) {
  const themeId = useThemeStore((s) => s.themeId);
  const [launchThemeId] = useState(themeId);
  const subTheme = festive && themeId === launchThemeId ? BASE_SUB_THEME : themeId;

  return (
    <ColorSubThemeContext.Provider value={subTheme}>
      <Theme name={mode}>
        <Theme name={subTheme}>{children}</Theme>
      </Theme>
    </ColorSubThemeContext.Provider>
  );
}
