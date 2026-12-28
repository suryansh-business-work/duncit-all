import { gql } from '@/generated/graphql';

/**
 * The signed-in person's own account: the portal's Profile page, with the same
 * operations the shared portal shell sends.
 */
export const CrmAppMyProfileDetailsDocument = gql(`
  query CrmAppMyProfileDetails {
    me {
      user_id
      first_name
      last_name
      email
      profile_photo
      roles
      bio
      profile_visibility
      profile_links { label url }
    }
  }
`);

export const CrmAppUpdateMyProfileDocument = gql(`
  mutation CrmAppUpdateMyProfile($input: UpdateMyProfileInput!) {
    updateMyProfile(input: $input) { user_id first_name last_name }
  }
`);

export const CrmAppSetProfileVisibilityDocument = gql(`
  mutation CrmAppSetProfileVisibility($visibility: ProfileVisibility!) {
    updateMyProfileVisibility(visibility: $visibility) { user_id profile_visibility }
  }
`);

/** Which features are switched on; the language switcher is behind one (public). */
export const CrmAppFeatureFlagsDocument = gql(`
  query CrmAppFeatureFlags {
    publicFeatureFlags { key enabled }
  }
`);

export const CrmAppSetMyLocaleDocument = gql(`
  mutation CrmAppSetMyLocale($locale: String!) {
    setMyLocale(locale: $locale) { user_id locale }
  }
`);

/** The consoles there are and which of the person's roles open each. */
export const CrmAppMyPortalAccessDocument = gql(`
  query CrmAppMyPortalAccess {
    myPortalAccess { key name url has_access required_roles }
  }
`);

/** What the account can sign in with, and when it last did. */
export const CrmAppMyConnectedAccountsDocument = gql(`
  query CrmAppMyConnectedAccounts {
    myConnectedAccounts {
      has_password
      password_changed_at
      last_login_at
      last_login_provider
      two_factor_enabled
      two_factor_enabled_at
      two_factor_recovery_codes_left
      google { google_email }
    }
  }
`);

/** The account's own recent sign-ins, newest first; 100 is the server's cap. */
export const CrmAppMyLoginActivityDocument = gql(`
  query CrmAppMyLoginActivity {
    myLoginActivity(limit: 100) {
      retention_days
      entries {
        id
        signed_in_at
        provider
        ip
        city
        region
        country
        browser
        os
        device_type
        surface
        origin_host
      }
    }
  }
`);

export const CrmAppRequestPasswordChangeOtpDocument = gql(`
  mutation CrmAppRequestPasswordChangeOtp($input: RequestPasswordChangeInput!) {
    requestPasswordChangeOtp(input: $input) { ok expires_at resend_after_seconds }
  }
`);

export const CrmAppChangePasswordWithOtpDocument = gql(`
  mutation CrmAppChangePasswordWithOtp($input: ChangePasswordInput!) {
    changePasswordWithOtp(input: $input)
  }
`);

/**
 * A fresh secret for an authenticator app; nothing changes until a code proves
 * it. `otpauth_url` opens the authenticator on this same phone, which cannot
 * scan its own screen.
 */
export const CrmAppStartTwoFactorSetupDocument = gql(`
  mutation CrmAppStartTwoFactorSetup {
    startTwoFactorSetup { secret otpauth_url qr_code_data_url }
  }
`);

export const CrmAppEnableTwoFactorDocument = gql(`
  mutation CrmAppEnableTwoFactor($code: String!) {
    enableTwoFactor(code: $code) { recovery_codes }
  }
`);

export const CrmAppDisableTwoFactorDocument = gql(`
  mutation CrmAppDisableTwoFactor($code: String!) {
    disableTwoFactor(code: $code) { two_factor_enabled }
  }
`);

export const CrmAppSignOutEverywhereDocument = gql(`
  mutation CrmAppSignOutEverywhere {
    signOutEverywhere
  }
`);

/** Which emails this account receives. */
export const CrmAppMyMailPreferencesDocument = gql(`
  query CrmAppMyMailPreferences {
    myMailPreferences { email categories { category required enabled } }
  }
`);

export const CrmAppSetMyMailPreferenceDocument = gql(`
  mutation CrmAppSetMyMailPreference($category: String!, $enabled: Boolean!) {
    setMyMailPreference(category: $category, enabled: $enabled) {
      email
      categories { category required enabled }
    }
  }
`);

/** Which WhatsApp messages this account receives, and whether it has a number to send to. */
export const CrmAppMyWhatsappPreferenceDocument = gql(`
  query CrmAppMyWhatsappPreference {
    myWhatsappPreference { destination reachable categories { category required enabled } }
  }
`);

export const CrmAppSetMyWhatsappPreferenceDocument = gql(`
  mutation CrmAppSetMyWhatsappPreference($category: String!, $enabled: Boolean!) {
    setMyWhatsappPreference(category: $category, enabled: $enabled) {
      destination
      reachable
      categories { category required enabled }
    }
  }
`);

/** Where sign-in and verification codes may be sent. */
export const CrmAppMyCommPreferenceDocument = gql(`
  query CrmAppMyCommPreference {
    myCommunicationPreference {
      channels { channel reachable destination otp_enabled otp_can_disable }
    }
  }
`);

export const CrmAppSetMyOtpChannelDocument = gql(`
  mutation CrmAppSetMyOtpChannel($channel: CommChannel!, $enabled: Boolean!) {
    setMyOtpChannel(channel: $channel, enabled: $enabled) {
      channels { channel reachable destination otp_enabled otp_can_disable }
    }
  }
`);
