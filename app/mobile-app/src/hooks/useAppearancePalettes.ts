import { useEffect, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { colorThemeDefaults, colorThemes, type ModeColors } from '@duncit/auth-tokens';
import {
  colorThemePalettes,
  resolveThemeTokens,
  type ColorThemeBranding,
  type ThemePalettes,
  type ThemeTokenSettings,
} from '@duncit/utils';

import { useThemeStore } from '@/stores/theme.store';

type AppearanceBranding = ColorThemeBranding & ThemeTokenSettings<ModeColors>;

/**
 * The palettes the app paints with: the colour theme chosen in Sidebar →
 * Appearance (or Admin → Branding's default), with Branding → Theme tokens laid
 * over it when the admin set them to Server. It also feeds the theme store the
 * device's scheme (for "System") and Branding's defaults.
 *
 * The default theme answers `local` itself — the bundled base palettes ARE the
 * default theme — so the static Tamagui config is kept until someone picks
 * another one. mWeb twin: ColorModeProvider.
 */
export function useAppearancePalettes(
  local: ThemePalettes<ModeColors>,
  branding: AppearanceBranding | null | undefined,
): ThemePalettes<ModeColors> {
  const device = useColorScheme();
  const syncDevice = useThemeStore((s) => s.syncDevice);
  const syncBranding = useThemeStore((s) => s.syncBranding);
  const themeId = useThemeStore((s) => s.themeId);

  useEffect(() => syncDevice(device), [device, syncDevice]);
  useEffect(() => syncBranding(branding), [branding, syncBranding]);

  const base = useMemo(
    () =>
      themeId === colorThemeDefaults.theme
        ? local
        : colorThemePalettes(colorThemes, themeId, colorThemeDefaults.theme),
    [themeId, local],
  );
  return useMemo(() => resolveThemeTokens(base, branding), [base, branding]);
}
