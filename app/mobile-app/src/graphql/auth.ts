import { gql } from '@/generated/graphql';

/**
 * Auth GraphQL operations. The mobile app hits the same server as mWeb; these
 * mirror mWeb's REGISTER / login / Google mutations. Typed via codegen.
 */
export const RegisterDocument = gql(`
  mutation MobileRegister($input: RegisterInput!) {
    register(input: $input) {
      token
      user {
        user_id
        first_name
        last_name
        email
        onboarding_survey_completed
      }
    }
  }
`);

export const LoginDocument = gql(`
  mutation MobileLogin($input: LoginInput!) {
    login(input: $input) {
      token
      user {
        user_id
        first_name
        email
        onboarding_survey_completed
      }
    }
  }
`);

/** Continue with OTP, step one — send a sign-in code to the chosen channel. */
export const RequestLoginOtpDocument = gql(`
  mutation MobileRequestLoginOtp($input: RequestLoginOtpInput!) {
    requestLoginOtp(input: $input) {
      ok
      registered
      channel
      expires_at
      resend_after_seconds
      expires_in_minutes
      sent
      test_code
    }
  }
`);

/** Step two — trade a correct code for the session a password would produce. */
export const LoginWithOtpDocument = gql(`
  mutation MobileLoginWithOtp($input: LoginWithOtpInput!) {
    loginWithOtp(input: $input) {
      token
      user {
        user_id
        email
        onboarding_survey_completed
      }
    }
  }
`);

/** Step one of recovery — find the account and send a code on its channel. */
export const RequestPasswordResetCodeDocument = gql(`
  mutation MobileRequestPasswordResetCode($input: PasswordResetLookupInput!) {
    requestPasswordResetCode(input: $input) {
      ok
      registered
      channel
      expires_at
      resend_after_seconds
      expires_in_minutes
      sent
      test_code
    }
  }
`);

/** Step two — prove the code and take the grant that sets the password. */
export const VerifyPasswordResetCodeDocument = gql(`
  mutation MobileVerifyPasswordResetCode($input: VerifyPasswordResetCodeInput!) {
    verifyPasswordResetCode(input: $input) {
      ok
      reset_token
    }
  }
`);

/** Step three — spend the grant. */
export const CompletePasswordResetDocument = gql(`
  mutation MobileCompletePasswordReset($input: CompletePasswordResetInput!) {
    completePasswordReset(input: $input)
  }
`);

export const SignupWithGoogleDocument = gql(`
  mutation MobileSignupWithGoogle($input: GoogleSignupInput!) {
    signupWithGoogle(input: $input) {
      token
      user {
        user_id
        email
        onboarding_survey_completed
      }
    }
  }
`);

export const LoginWithGoogleDocument = gql(`
  mutation MobileLoginWithGoogle($input: GoogleAuthInput!) {
    loginWithGoogle(input: $input) {
      token
      user {
        user_id
        email
        onboarding_survey_completed
      }
    }
  }
`);

/** The "allow" half of the consent step: grants Google sign-in to an existing
 * email/password account and returns the same session a login would have. Sent
 * with the SAME id_token loginWithGoogle just rejected. mWeb twin. */
export const LinkGoogleAccountDocument = gql(`
  mutation MobileLinkGoogleAccount($input: GoogleAuthInput!) {
    linkGoogleAccount(input: $input) {
      token
      user {
        user_id
        email
        onboarding_survey_completed
      }
    }
  }
`);

/** Sign in with Apple — the same answers as MobileLoginWithGoogle, from the Apple door. */
export const LoginWithAppleDocument = gql(`
  mutation MobileLoginWithApple($input: AppleAuthInput!) {
    loginWithApple(input: $input) {
      token
      user {
        user_id
        email
        onboarding_survey_completed
      }
    }
  }
`);

/** The Apple half of the consent step, sent with the id_token loginWithApple refused. */
export const LinkAppleAccountDocument = gql(`
  mutation MobileLinkAppleAccount($input: AppleAuthInput!) {
    linkAppleAccount(input: $input) {
      token
      user {
        user_id
        email
        onboarding_survey_completed
      }
    }
  }
`);

export const SignupWithAppleDocument = gql(`
  mutation MobileSignupWithApple($input: AppleSignupInput!) {
    signupWithApple(input: $input) {
      token
      user {
        user_id
        email
        onboarding_survey_completed
      }
    }
  }
`);

/**
 * Signup step four — proving the WhatsApp number BEFORE the account exists.
 *
 * Both are public, because there is nobody to authenticate yet: this step is
 * what decides whether an account is created at all. The proof the second one
 * returns is spent by `register` / `signupWithGoogle`, once.
 */
export const RequestSignupWhatsAppOtpDocument = gql(`
  mutation MobileRequestSignupWhatsAppOtp($ext: String!, $num: String!, $email: String) {
    requestSignupWhatsAppOtp(phone_extension: $ext, phone_number: $num, email: $email) {
      ok
      dev_otp
      expires_at
      resend_after_seconds
    }
  }
`);

/**
 * Signup step two, as it is typed: is this email / this number still free?
 * Fired from a debounced box, so the selection is deliberately the two
 * booleans — a keystroke must not drag anything else with it.
 */
export const SignupContactAvailabilityDocument = gql(`
  query MobileSignupContactAvailability($email: String, $ext: String, $num: String) {
    signupContactAvailability(email: $email, phone_extension: $ext, phone_number: $num) {
      email_available
      phone_available
    }
  }
`);

/**
 * Asked the moment Google or Apple returns on the signup screen: is this
 * person already on Duncit? Read-only on the server — no session, no sign-in
 * notice. mWeb twin: SOCIAL_SIGNUP_STATUS.
 */
export const SocialSignupStatusDocument = gql(`
  query MobileSocialSignupStatus($input: SocialSignupStatusInput!) {
    socialSignupStatus(input: $input) {
      exists
      email
    }
  }
`);

export const VerifySignupWhatsAppOtpDocument = gql(`
  mutation MobileVerifySignupWhatsAppOtp($ext: String!, $num: String!, $otp: String!) {
    verifySignupWhatsAppOtp(phone_extension: $ext, phone_number: $num, otp: $otp) {
      ok
      whatsapp_token
    }
  }
`);
