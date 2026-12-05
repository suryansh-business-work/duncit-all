import { useMemo } from 'react';
import { colorThemeDefaults, colorThemes, type ModeColors } from '@duncit/auth-tokens';
import {
  colorThemePalettes,
  resolveThemeTokens,
  type ThemePalettes,
  type ThemeTokenSettings,
} from '@duncit/utils';

import config, { LOCAL_PALETTES, createBrandConfig } from '../../tamagui.config';

/**
 * The Tamagui config the app root hands its provider: the bundled one until an
 * admin font, other palettes or Branding → Theme tokens are in play, then one
 * rebuilt around them.
 *
 * Tamagui reads the config once, when the provider mounts, so the rebuilt one
 * only matters for the first paint. A colour theme picked later in Sidebar →
 * Appearance repaints through the sub-theme registered for it here (every
 * colour theme, with the admin's tokens laid over it), which ColorThemeLayer
 * switches to.
 */
export function useBrandTamaguiConfig(
  brandFont: string | undefined,
  palettes: ThemePalettes<ModeColors>,
  tokenSettings?: ThemeTokenSettings<ModeColors> | null,
) {
  return useMemo(() => {
    // `resolveThemeTokens` changes nothing unless the admin set the tokens to Server.
    const adminTokens = tokenSettings?.theme_token_source === 'SERVER';
    const isBundled = !brandFont && palettes === LOCAL_PALETTES && !adminTokens;
    if (isBundled) return config;
    return createBrandConfig(brandFont, palettes, (id) =>
      resolveThemeTokens(
        colorThemePalettes(colorThemes, id, colorThemeDefaults.theme),
        tokenSettings,
      ),
    );
  }, [brandFont, palettes, tokenSettings]);
}
