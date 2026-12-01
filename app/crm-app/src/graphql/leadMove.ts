import { gql } from '@/generated/graphql';

/** CRM › Tools › Move leads — the portal page's picker and its move. */
export const CrmAppLeadsToMoveDocument = gql(`
  query CrmAppLeadsToMove($entity_type: CrmEntityType!, $query: TableQueryInput) {
    crmLeadsToMove(entity_type: $entity_type, query: $query) {
      total
      rows { id name city area lead_status assigned_to quality_score created_at }
    }
  }
`);

export const CrmAppMoveLeadsDocument = gql(`
  mutation CrmAppMoveLeads($input: CrmLeadMoveInput!) {
    moveCrmLeads(input: $input) {
      to moved skipped failed
      rows { lead_id name outcome reason carried_fields }
    }
  }
`);
