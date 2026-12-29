import { gql } from '@apollo/client';

export const APPLY_REFERRAL = gql`
  mutation ApplyReferralOnSignup($code: String!) {
    applyReferralCode(code: $code) {
      code
      coins_per_referral
    }
  }
`;
