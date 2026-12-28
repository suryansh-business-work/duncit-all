import { gql } from '@/generated/graphql';

/**
 * Sign-in: the CRM portal's own console login (portal_key `crm`), so the
 * server applies the same portal gate, 2FA and Security Verification.
 */
export const CrmAppLoginDocument = gql(`
  mutation CrmAppLogin($input: LoginInput!) {
    login(input: $input) {
      token
      user { user_id first_name last_name email roles }
    }
  }
`);

export const CrmAppTwoFactorDocument = gql(`
  mutation CrmAppTwoFactor($input: TwoFactorLoginInput!) {
    completeTwoFactorLogin(input: $input) {
      token
      user { user_id first_name last_name email roles }
    }
  }
`);

/** Sign in with an emailed code instead of a password — the portal's "Login with OTP". */
export const CrmAppRequestLoginOtpDocument = gql(`
  mutation CrmAppRequestLoginOtp($input: PortalLoginOtpRequestInput!) {
    requestPortalLoginOtp(input: $input) { ok expires_at resend_after_seconds }
  }
`);

export const CrmAppOtpLoginDocument = gql(`
  mutation CrmAppOtpLogin($input: PortalLoginOtpInput!) {
    loginWithPortalOtp(input: $input) {
      token
      user { user_id first_name last_name email roles }
    }
  }
`);

/** Admin Branding's legal links and support address, shown under the sign-in card (public). */
export const CrmAppBrandingDocument = gql(`
  query CrmAppBranding {
    branding { terms_url privacy_url support_email }
  }
`);

/** The demo workspace's server, when Duncit has one (public). */
export const CrmAppDemoServerDocument = gql(`
  query CrmAppDemoServer {
    publicClientConfig { crm_demo_server_url }
  }
`);

/** Who is signed in, re-read on launch so a role removed in the portal locks the app too. */
export const CrmAppMeDocument = gql(`
  query CrmAppMe {
    me { user_id first_name last_name email profile_photo roles locale }
  }
`);

export const CrmAppSecurityChallengeDocument = gql(`
  query CrmAppSecurityChallenge {
    portalSecurityChallenge {
      policy_version
      reverify
      user_name
      sections { key title paragraphs }
      exception { id status reason decision_note expires_at }
    }
  }
`);

export const CrmAppSubmitSecurityDocument = gql(`
  mutation CrmAppSubmitSecurity($input: PortalSecurityVerificationInput!) {
    submitPortalSecurityVerification(input: $input) { token }
  }
`);

export const CrmAppRequestSecurityExceptionDocument = gql(`
  mutation CrmAppRequestSecurityException($input: PortalSecurityExceptionRequestInput!) {
    requestPortalSecurityException(input: $input) { id status reason decision_note expires_at }
  }
`);
