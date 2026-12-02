import { useEffect, useMemo, useRef } from 'react';
import { updateTheme } from 'tamagui';
import type { ModeColors } from '@duncit/auth-tokens';
import type { ThemePalettes } from '@duncit/utils';

import config, { LOCAL_PALETTES, brandThemes, createBrandConfig } from '../../tamagui.config';

/**
 * The Tamagui config the app root hands its provider: the bundled one until an
 * admin font or other palettes are in play, then one rebuilt around them.
 *
 * A rebuilt config alone does not repaint what is already on screen — Tamagui
 * reads a mounted screen's theme once — so a colour theme picked in Sidebar →
 * Appearance (or a festive look going live) also writes the new light and dark
 * keys into the live themes, which repaints every mounted component at once.
 */
export function useBrandTamaguiConfig(
  brandFont: string | undefined,
  palettes: ThemePalettes<ModeColors>,
) {
  const tamaguiConfig = useMemo(() => {
    const isBundled = !brandFont && palettes === LOCAL_PALETTES;
    return isBundled ? config : createBrandConfig(brandFont, palettes);
  }, [brandFont, palettes]);

  // The first paint already uses these palettes; only a later change repaints.
  const painted = useRef(palettes);
  useEffect(() => {
    if (painted.current === palettes) return;
    painted.current = palettes;
    const brand = brandThemes(palettes);
    updateTheme({ name: 'light', theme: brand.light });
    updateTheme({ name: 'dark', theme: brand.dark });
  }, [palettes]);

  return tamaguiConfig;
}
