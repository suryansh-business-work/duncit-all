import { gql } from '@apollo/client';

/** The admin user page's Verification tab: every type, unmasked for review, with what the bank or KYC vendor found. */
export const USER_VERIFICATIONS_TABLE = gql`
  query AdminUserVerificationsTable($user_id: ID!, $query: TableQueryInput) {
    userVerificationsTable(user_id: $user_id, query: $query) {
      total
      rows {
        type
        status
        document_url
        address {
          line1
          line2
          city
          state
          pincode
          country
        }
        reject_reason
        contact_number
        aadhaar_last4
        pan_number
        bank {
          payout_method
          account_holder_name
          account_number
          ifsc_code
          upi_id
        }
        bank_check {
          state
          registered_name
        }
        vendor_check {
          state
          registered_name
        }
      }
    }
  }
`;

export const REVIEW = gql`
  mutation AdminReviewVerification(
    $user_id: ID!
    $type: VerificationType!
    $status: VerificationStatus!
    $reject_reason: String
  ) {
    reviewVerification(
      user_id: $user_id
      type: $type
      status: $status
      reject_reason: $reject_reason
    ) {
      type
      status
    }
  }
`;
