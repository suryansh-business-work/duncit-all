import { gql } from '@apollo/client';
import type { CrmLeadType } from '../leads-page/queries';

/** A lead offered for moving: enough to pick it, no contact details. */
export interface CrmLeadToMove {
  id: string;
  entity_type: CrmLeadType;
  name: string;
  city: string;
  area: string;
  lead_status: string;
  assigned_to: string;
  quality_score: number | null;
  created_at: string | null;
}

/** SKIPPED: the lead was already of the target type. */
export type CrmLeadMoveOutcome = 'MOVED' | 'SKIPPED' | 'FAILED';

export interface CrmLeadMoveRow {
  lead_id: string;
  name: string;
  outcome: CrmLeadMoveOutcome;
  reason: string;
  /** Fields the target type has no place for, kept in the lead's notes. */
  carried_fields: string[];
}

export interface CrmLeadMoveResult {
  from: CrmLeadType;
  to: CrmLeadType;
  moved: number;
  skipped: number;
  failed: number;
  rows: CrmLeadMoveRow[];
}

export interface CrmLeadMoveInput {
  from: CrmLeadType;
  to: CrmLeadType;
  lead_ids: string[];
  reason: string | null;
}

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
