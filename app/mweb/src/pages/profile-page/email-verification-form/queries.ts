import { gql } from '@apollo/client';

export const REQUEST_EMAIL_OTP = gql`
  mutation RequestEmailVerificationOtp {
    requestEmailVerificationOtp {
      ok
      dev_otp
      expires_at
      resend_after_seconds
    }
  }
`;

export const VERIFY_EMAIL_OTP = gql`
  mutation VerifyEmailVerificationOtp($otp: String!) {
    verifyEmailVerificationOtp(otp: $otp) {
      user_id
      is_email_verified
    }
  }
`;
