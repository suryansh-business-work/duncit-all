import { gql } from '@/generated/graphql';

/**
 * Branding query — the SAME server `branding` setting mWeb's <AuthLogo/> reads,
 * so the logo + app name on the mobile auth screens come from one common source
 * (rule: "logo se lekar design sab common jagah se aana chahiye"). Typed via
 * codegen (rule 13).
 */
export const BrandingDocument = gql(`
  query MobileBranding {
    branding {
      app_name
      website_header_logo_url
      logo_url
      primary_color
      mobile_favicon_url
      mobile_logo_url
      mobile_splash_url
      mobile_splash_type
      mobile_splash_fold_url
      mobile_splash_fold_type
      venues_card_video_url
      login_background_image_enabled
      login_background_image_url
      login_background_video_enabled
      login_background_video_url
      terms_url
      privacy_url
      mobile_font_family
      home_all_vibe_icon_url
      home_all_vibe_icon_layout {
        position
        width
        height
      }
      home_show_all_vibe_categories
      home_vibe_heading
      home_vibe_subheading
      home_header_tagline
      theme_token_source
      theme_tokens_light {
        bg
        surface
        soft
        ink
        muted
        border
        inputBorder
        primary
        primaryHover
        primaryActive
        onPrimary
        accent
        onAccent
        brand
        success
        warning
        error
        info
        onSemantic
      }
      theme_tokens_dark {
        bg
        surface
        soft
        ink
        muted
        border
        inputBorder
        primary
        primaryHover
        primaryActive
        onPrimary
        accent
        onAccent
        brand
        success
        warning
        error
        info
        onSemantic
      }
      occasional_icons {
        slug
        label
        starts_at
        ends_at
        icon_url
        fallback_icon
        is_active
        sort_order
      }
    }
  }
`);
