import { gql } from '@apollo/client';
import type { DarkPatternAudit } from './audit-certificate';

export type ComplaintStatus = 'RECEIVED' | 'IN_REVIEW' | 'RESOLVED' | 'REJECTED';

/** One complaint or dispute raised with the pet store. Duncit's grievances are never here. */
export interface StoreComplaint {
  id: string;
  grievance_no: string;
  category: string;
  order_no: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  description: string;
  status: ComplaintStatus;
  resolution: string;
  handled_by_name: string;
  acknowledged_at: string | null;
  redress_due_at: string;
  resolved_at: string | null;
  created_at: string;
  history: { status: ComplaintStatus; note: string; by_name: string; at: string }[];
}

const COMPLAINT_FIELDS = gql`
  fragment StoreComplaintFields on StoreGrievance {
    id
    grievance_no
    category
    order_no
    name
    email
    phone
    subject
    description
    status
    resolution
    handled_by_name
    acknowledged_at
    redress_due_at
    resolved_at
    created_at
    history {
      status
      note
      by_name
      at
    }
  }
`;

export const STORE_COMPLAINTS_TABLE = gql`
  query StoreGrievancesTable($query: TableQueryInput) {
    storeGrievancesTable(query: $query) {
      total
      rows {
        ...StoreComplaintFields
      }
    }
  }
  ${COMPLAINT_FIELDS}
`;

export interface StoreComplaintStats {
  storeGrievanceStats: { total: number; overdue: number; by_status: { status: ComplaintStatus; count: number }[] };
}

export const STORE_COMPLAINT_STATS = gql`
  query StoreGrievanceStats {
    storeGrievanceStats {
      total
      overdue
      by_status {
        status
        count
      }
    }
  }
`;

export const ANSWER_COMPLAINT = gql`
  mutation StoreUpdateGrievance($id: ID!, $input: StoreUpdateGrievanceInput!) {
    storeUpdateGrievance(id: $id, input: $input) {
      ...StoreComplaintFields
    }
  }
  ${COMPLAINT_FIELDS}
`;

const LEGAL_FIELDS = gql`
  fragment StoreLegalInfoFields on StoreLegalInfo {
    legal_name
    entity_type
    registration_no
    gstin
    registered_address
    business_address
    support_email
    support_phone
    updated_at
    officer {
      name
      designation
      email
      phone
      address
    }
    dark_pattern_audit {
      audited_on
      certified_by
      current
    }
  }
`;

export interface StoreLegalInfoData {
  storeLegalInfo: { updated_at: string | null; officer: object; dark_pattern_audit: DarkPatternAudit };
}

export const STORE_LEGAL_INFO = gql`
  query StoreLegalInfo {
    storeLegalInfo {
      ...StoreLegalInfoFields
    }
  }
  ${LEGAL_FIELDS}
`;

export const SAVE_STORE_LEGAL_INFO = gql`
  mutation StoreSaveLegalInfo($input: StoreLegalInfoInput!) {
    storeSaveLegalInfo(input: $input) {
      ...StoreLegalInfoFields
    }
  }
  ${LEGAL_FIELDS}
`;

export const SAVE_STORE_OFFICER = gql`
  mutation StoreSaveGrievanceOfficer($input: StoreGrievanceOfficerInput!) {
    storeSaveGrievanceOfficer(input: $input) {
      ...StoreLegalInfoFields
    }
  }
  ${LEGAL_FIELDS}
`;

export const SAVE_STORE_AUDIT = gql`
  mutation StoreSaveDarkPatternAudit($input: StoreDarkPatternAuditInput!) {
    storeSaveDarkPatternAudit(input: $input) {
      ...StoreLegalInfoFields
    }
  }
  ${LEGAL_FIELDS}
`;
