import { gql } from '@apollo/client';
import type { Verification } from '@duncit/verification';

export interface LeadVerificationsResult {
  crmLeadVerifications: {
    user_id: string | null;
    full_name: string | null;
    verifications: Verification[];
  };
}

/** The verifications of the Duncit account matched to a CRM lead — the same query the CRM app sends. */
export const CRM_LEAD_VERIFICATIONS = gql`
  query CrmLeadVerifications($entity_type: CrmEntityType!, $lead_id: ID!) {
    crmLeadVerifications(entity_type: $entity_type, lead_id: $lead_id) {
      user_id
      full_name
      verifications {
        type
        status
        document_url
        reject_reason
        contact_number
        address {
          line1
          line2
          city
          state
          pincode
          country
        }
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
