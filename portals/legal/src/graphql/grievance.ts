import { gql } from '@apollo/client';
import type { GrievanceStatus } from '@duncit/utils';

export const GRIEVANCE_FIELDS = gql`
  fragment GrievanceFields on GrievanceTicket {
    id
    grievance_no
    source
    name
    email
    phone
    address
    support_ticket_ref
    subject
    description
    status
    resolution
    resolved_at
    acknowledged_at
    redress_due_at
    history {
      status
      note
      by_name
      at
    }
    handled_by_name
    created_at
    updated_at
  }
`;

export const GRIEVANCE_TICKETS_TABLE = gql`
  query GrievanceTicketsTable($query: TableQueryInput) {
    grievanceTicketsTable(query: $query) {
      total
      rows {
        ...GrievanceFields
      }
    }
  }
  ${GRIEVANCE_FIELDS}
`;

export const UPDATE_GRIEVANCE_STATUS = gql`
  mutation UpdateGrievanceStatus($id: ID!, $input: UpdateGrievanceStatusInput!) {
    updateGrievanceStatus(id: $id, input: $input) {
      ...GrievanceFields
    }
  }
  ${GRIEVANCE_FIELDS}
`;

export const GRIEVANCE_STATS = gql`
  query GrievanceStats {
    grievanceStats {
      overdue
    }
  }
`;

/** Everything Duncit publishes about itself. The pet store's is separate, in the ecomm portal. */
export const GRIEVANCE_OFFICER = gql`
  query GrievanceOfficer {
    legalInfo {
      legal_name
      entity_type
      registration_no
      gstin
      registered_address
      business_address
      support_email
      support_phone
      dark_pattern_audit {
        audited_on
        certified_by
        current
      }
      updated_at
    }
    grievanceOfficer {
      name
      designation
      email
      phone
      address
      updated_at
    }
  }
`;

export const SAVE_GRIEVANCE_OFFICER = gql`
  mutation SaveGrievanceOfficer($input: SaveGrievanceOfficerInput!) {
    saveGrievanceOfficer(input: $input) {
      updated_at
    }
  }
`;

export const SAVE_LEGAL_INFO = gql`
  mutation SaveLegalInfo($input: LegalInfoInput!) {
    saveLegalInfo(input: $input) {
      updated_at
    }
  }
`;

export const SAVE_DARK_PATTERN_AUDIT = gql`
  mutation SaveDarkPatternAudit($input: DarkPatternAuditInput!) {
    saveDarkPatternAudit(input: $input) {
      updated_at
    }
  }
`;

export type GrievanceSource = 'APP' | 'WEBSITE' | 'PORTAL' | 'EMAIL';

export interface GrievanceTicket {
  id: string;
  /** Permanent handle, GRV-000001. Never edited, never reused. */
  grievance_no: string;
  source: GrievanceSource;
  name: string;
  email: string;
  phone: string;
  address: string;
  /** The support ticket it follows. Blank is fine: a grievance needs none. */
  support_ticket_ref: string;
  subject: string;
  description: string;
  status: GrievanceStatus;
  resolution: string;
  resolved_at: string | null;
  acknowledged_at: string | null;
  /** The limit for deciding it. */
  redress_due_at: string;
  /** What happened to it, oldest first. */
  history: { status: GrievanceStatus; note: string; by_name: string; at: string }[];
  handled_by_name: string;
  created_at: string;
  updated_at: string;
}

/** The two published records, each edited by its own form. */
export interface PublishedLegalDetails {
  legalInfo: {
    updated_at: string | null;
    dark_pattern_audit: { audited_on: string; certified_by: string; current: boolean };
  };
  grievanceOfficer: { updated_at: string | null };
}

/** Status labels, and the colour each one wears in the queue. */
export const GRIEVANCE_STATUS_LABEL: Record<GrievanceStatus, string> = {
  RECEIVED: 'Received',
  IN_REVIEW: 'In review',
  RESOLVED: 'Resolved',
  REJECTED: 'Rejected',
};

export const GRIEVANCE_STATUS_COLOR: Record<
  GrievanceStatus,
  'default' | 'info' | 'success' | 'error'
> = {
  RECEIVED: 'default',
  IN_REVIEW: 'info',
  RESOLVED: 'success',
  REJECTED: 'error',
};

export const GRIEVANCE_STATUS_OPTIONS = (
  Object.keys(GRIEVANCE_STATUS_LABEL) as GrievanceStatus[]
).map((value) => ({ value, label: GRIEVANCE_STATUS_LABEL[value] }));
