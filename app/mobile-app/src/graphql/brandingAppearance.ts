import { gql } from '@/generated/graphql';

/**
 * The colour-theme redesign's Branding fields: the default theme and mode, the
 * themes offered, and the Home host card's picture. A document of its own, not
 * part of MobileBranding: a server older than these fields fails only this
 * request, and the app keeps its logo, tagline, fonts and theme tokens.
 * mWeb twin: hooks/useColorThemeChoice (COLOR_THEME_BRANDING).
 */
export const BrandingAppearanceDocument = gql(`
  query MobileBrandingAppearance {
    branding {
      default_color_theme
      default_color_mode
      enabled_color_themes
      home_host_cta_image_url
    }
  }
`);
