import { useState, type ReactNode } from 'react';
import { Theme } from 'tamagui';

import { useThemeStore } from '@/stores/theme.store';
import { BASE_SUB_THEME } from '../../tamagui.config';

interface ColorThemeLayerProps {
  /** The mode on screen (a festive look may pin it). */
  mode: 'light' | 'dark';
  children: ReactNode;
}

/**
 * The mode, then the colour theme picked in Sidebar → Appearance, as nested
 * Tamagui themes. Tamagui reads its config once, so a theme picked after launch
 * repaints by switching to its registered sub-theme (`dark_ocean`) right away,
 * with no restart. The theme the app opened with stays on `base`, the launch
 * palettes, which keep a festive look and Branding → Theme tokens. Both levels
 * always render, so a switch repaints the tree without remounting it.
 */
export function ColorThemeLayer({ mode, children }: Readonly<ColorThemeLayerProps>) {
  const themeId = useThemeStore((s) => s.themeId);
  const [launchThemeId] = useState(themeId);
  const subTheme = themeId === launchThemeId ? BASE_SUB_THEME : themeId;

  return (
    <Theme name={mode}>
      <Theme name={subTheme}>{children}</Theme>
    </Theme>
  );
}
