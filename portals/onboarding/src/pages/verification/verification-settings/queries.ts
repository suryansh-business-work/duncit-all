import { gql } from '@apollo/client';

const SETTINGS_FIELDS = gql`
  fragment OnboardingVerificationSettingsFields on VerificationSettings {
    kyc_vendor
    kyc_vendor_daily_attempts
    bank_verification_daily_attempts
    vendors {
      vendor
      configured
      test_mode
      aadhaar_otp
    }
    updated_at
  }
`;

export const VERIFICATION_SETTINGS = gql`
  query OnboardingVerificationSettings {
    verificationSettings {
      ...OnboardingVerificationSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

export const UPDATE_VERIFICATION_SETTINGS = gql`
  mutation OnboardingUpdateVerificationSettings($input: VerificationSettingsInput!) {
    updateVerificationSettings(input: $input) {
      ...OnboardingVerificationSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;
