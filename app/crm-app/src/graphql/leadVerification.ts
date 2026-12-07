import { gql } from '@/generated/graphql';

/**
 * The lead page's Verification tab: the verifications of the Duncit account
 * matched to the lead by phone or email — the same query the CRM portal's tab
 * sends, read-only (an admin decides each row in User Management).
 */
export const CrmAppLeadVerificationsDocument = gql(`
  query CrmAppLeadVerifications($entity_type: CrmEntityType!, $lead_id: ID!) {
    crmLeadVerifications(entity_type: $entity_type, lead_id: $lead_id) {
      user_id
      full_name
      verifications {
        type
        status
        reject_reason
        contact_number
        aadhaar_last4
        pan_number
        bank { payout_method account_holder_name account_number ifsc_code upi_id }
        vendor_check { state registered_name }
      }
    }
  }
`);
