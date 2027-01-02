import { LOCAL_PALETTES } from '../../../mobile-app/tamagui.config';
import { useAppearancePalettes } from '@/hooks/useAppearancePalettes';
import { useBrandFont } from '@/hooks/useBrandFont';
import { useAppBranding } from '@/hooks/useBrandingAppearance';
import { useBranding } from '@/hooks/useBranding';
import { useBrandTamaguiConfig } from '@/hooks/useBrandTamaguiConfig';
import { useOccasionAppearance } from '@/hooks/useOccasionAppearance';
import { useThemeStore } from '@/stores/theme.store';

/**
 * The member app's whole theme chain — the admin's Branding font, colour theme
 * and tokens, the live occasion's palette, the light/dark pick — so every
 * studio app looks exactly like the Duncit app and follows every change made to it
 * in Admin. Only the festive overlay itself is left to the member app.
 */
export function useStudioAppTheme() {
  const scheme = useThemeStore((s) => s.scheme);
  const { data } = useBranding();
  const font = useBrandFont();
  const branding = useAppBranding(data?.branding);
  const palettes = useAppearancePalettes(LOCAL_PALETTES, branding);
  const appearance = useOccasionAppearance(palettes, scheme);
  const config = useBrandTamaguiConfig(font, appearance.palettes, branding);
  return {
    config,
    mode: appearance.mode,
    navTheme: appearance.navTheme,
    festive: Boolean(appearance.look),
  };
}
