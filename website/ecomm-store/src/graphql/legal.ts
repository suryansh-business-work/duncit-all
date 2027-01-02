import { gql, type TypedDocumentNode } from '@apollo/client';

/** The pet store's own business details, officer and complaints. Duncit's are separate and never read here. */
export type StoreComplaintStatus = 'RECEIVED' | 'IN_REVIEW' | 'RESOLVED' | 'REJECTED';

export type StoreComplaintCategory =
  | 'DELIVERY'
  | 'DAMAGED_OR_WRONG'
  | 'QUALITY_OR_EXPIRY'
  | 'RETURN_OR_REFUND'
  | 'PRICE_OR_PAYMENT'
  | 'PRIVACY'
  | 'OTHER';

export interface StoreOfficer {
  name: string;
  designation: string;
  email: string;
  phone: string;
  address: string;
}

/** Who runs the store. A field nobody has filled in is ''. */
export interface StoreLegalInfo {
  legal_name: string;
  entity_type: string;
  registration_no: string;
  gstin: string;
  registered_address: string;
  business_address: string;
  support_email: string;
  support_phone: string;
  officer: StoreOfficer;
  dark_pattern_audit: StoreDarkPatternAudit;
}

/** The yearly self-audit for dark patterns. `current` for a year from `audited_on`. */
export interface StoreDarkPatternAudit {
  audited_on: string;
  certified_by: string;
  current: boolean;
}

/** What a shopper may read about a complaint. */
export interface StoreComplaint {
  grievance_no: string;
  subject: string;
  status: StoreComplaintStatus;
  resolution: string;
  created_at: string;
  redress_due_at: string;
}

export interface StoreComplaintInput {
  category: StoreComplaintCategory;
  order_no: string | null;
  name: string;
  email: string;
  phone: string;
  subject: string;
  description: string;
  captcha_token?: string;
  captcha_answer?: string;
}

const COMPLAINT_FIELDS = gql`
  fragment EcommStoreComplaintFields on StoreGrievanceTrack {
    grievance_no
    subject
    status
    resolution
    created_at
    redress_due_at
  }
`;

export const STORE_LEGAL_INFO: TypedDocumentNode<{ storeLegalInfo: StoreLegalInfo }, Record<string, never>> = gql`
  query EcommStoreLegalInfo {
    storeLegalInfo {
      legal_name
      entity_type
      registration_no
      gstin
      registered_address
      business_address
      support_email
      support_phone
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
  }
`;

export const MY_COMPLAINTS: TypedDocumentNode<{ storeMyGrievances: StoreComplaint[] }, Record<string, never>> = gql`
  query EcommStoreMyComplaints {
    storeMyGrievances {
      ...EcommStoreComplaintFields
    }
  }
  ${COMPLAINT_FIELDS}
`;

export const TRACK_COMPLAINT: TypedDocumentNode<{ storeTrackGrievance: StoreComplaint | null }, { grievance_no: string; email: string }> = gql`
  query EcommStoreTrackComplaint($grievance_no: String!, $email: String!) {
    storeTrackGrievance(grievance_no: $grievance_no, email: $email) {
      ...EcommStoreComplaintFields
    }
  }
  ${COMPLAINT_FIELDS}
`;

export const SUBMIT_COMPLAINT: TypedDocumentNode<{ storeSubmitGrievance: StoreComplaint }, { input: StoreComplaintInput }> = gql`
  mutation EcommStoreSubmitComplaint($input: StoreSubmitGrievanceInput!) {
    storeSubmitGrievance(input: $input) {
      ...EcommStoreComplaintFields
    }
  }
  ${COMPLAINT_FIELDS}
`;
