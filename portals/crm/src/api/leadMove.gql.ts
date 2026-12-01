import { gql } from '@apollo/client';
import type {
  CrmLeadMoveResult as GqlCrmLeadMoveResult,
  CrmLeadMoveRow as GqlCrmLeadMoveRow,
  CrmLeadToMove as GqlCrmLeadToMove,
} from '@duncit/gql-types';

/** A lead offered for moving: enough to pick it, no contact details. */
export type CrmLeadToMove = Omit<GqlCrmLeadToMove, '__typename'>;

/** How one lead came out of a move; SKIPPED means it was already of the target type. */
export type CrmLeadMoveRow = Omit<GqlCrmLeadMoveRow, '__typename'>;

export type CrmLeadMoveResult = Omit<GqlCrmLeadMoveResult, '__typename' | 'rows'> & { rows: CrmLeadMoveRow[] };

export const CRM_LEADS_TO_MOVE = gql`
  query CrmLeadsToMove($entity_type: CrmEntityType!, $query: TableQueryInput) {
    crmLeadsToMove(entity_type: $entity_type, query: $query) {
      total
      rows {
        id
        entity_type
        name
        city
        area
        lead_status
        assigned_to
        quality_score
        created_at
      }
    }
  }
`;

export const MOVE_CRM_LEADS = gql`
  mutation MoveCrmLeads($input: CrmLeadMoveInput!) {
    moveCrmLeads(input: $input) {
      from
      to
      moved
      skipped
      failed
      rows {
        lead_id
        name
        outcome
        reason
        carried_fields
      }
    }
  }
`;
