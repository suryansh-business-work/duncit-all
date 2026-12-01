import { gql } from '@apollo/client';

export const WA_LEAD_STATS = gql`
  query WaLeadStats {
    waLeadStats {
      total_leads
      total_communities
      total_groups
      total_contacts
    }
  }
`;

export const WA_REFRESH = gql`
  mutation WaRefresh {
    waRefresh {
      communities
      groups
      contacts
      leads
      valid
      invalid
      duplicates
    }
  }
`;

const EXTRACTION_FIELDS = gql`
  fragment WaExtractionFields on WaExtraction {
    id
    status
    phase
    total
    processed
    valid
    invalid
    duplicates
    communities
    groups
    members
    hidden
    named
    already_leads
    duncit_users
    account_phone
    accounts_total
    accounts_done
    error
    started_at
    finished_at
  }
`;

export const WA_EXTRACTION = gql`
  ${EXTRACTION_FIELDS}
  query WaExtraction {
    waExtraction {
      ...WaExtractionFields
    }
  }
`;

export const WA_START_EXTRACTION = gql`
  ${EXTRACTION_FIELDS}
  mutation WaStartExtraction($input: WaExtractionInput) {
    waStartExtraction(input: $input) {
      ...WaExtractionFields
    }
  }
`;

export const WA_CANCEL_EXTRACTION = gql`
  ${EXTRACTION_FIELDS}
  mutation WaCancelExtraction {
    waCancelExtraction {
      ...WaExtractionFields
    }
  }
`;

export const WA_CLEAN_DATA = gql`
  mutation WaCleanData {
    waCleanData {
      removed_invalid
      removed_duplicates
      removed_contacts
      remaining
    }
  }
`;

export interface WaExtraction {
  id: string;
  status: 'RUNNING' | 'DONE' | 'FAILED' | 'CANCELLED';
  phase: string;
  total: number;
  processed: number;
  valid: number;
  invalid: number;
  duplicates: number;
  communities: number;
  groups: number;
  /** Group memberships read. */
  members: number;
  /** People whose number WhatsApp hides. */
  hidden: number;
  /** People with a name. */
  named: number;
  already_leads: number;
  duncit_users: number;
  /** The account being read now, and how many of the run's accounts are read. */
  account_phone?: string | null;
  accounts_total: number;
  accounts_done: number;
  error?: string | null;
  started_at?: string | null;
  finished_at?: string | null;
}

export interface WaLeadStats {
  total_leads: number;
  total_communities: number;
  total_groups: number;
  total_contacts: number;
}

export const WA_CREATE_USER_LEAD = gql`
  mutation WaCreateUserLead($input: WaCreateUserLeadInput!) {
    waCreateUserLead(input: $input) {
      id
      phone
      name
    }
  }
`;

export const WA_UPDATE_USER_LEAD = gql`
  mutation WaUpdateUserLead($id: ID!, $input: WaUpdateUserLeadInput!) {
    waUpdateUserLead(id: $id, input: $input) {
      id
      phone
      name
    }
  }
`;

export const WA_DELETE_USER_LEAD = gql`
  mutation WaDeleteUserLead($id: ID!) {
    waDeleteUserLead(id: $id)
  }
`;

export const WA_DELETE_USER_LEADS = gql`
  mutation WaDeleteUserLeads($ids: [ID!]!) {
    waDeleteUserLeads(ids: $ids)
  }
`;

export const WA_DELETE_SELECTED_USER_LEADS = gql`
  mutation WaDeleteSelectedUserLeads($selection: WaSelectionInput!, $expected: Int!) {
    waDeleteSelectedUserLeads(selection: $selection, expected: $expected)
  }
`;

export const WA_IMPORT_USER_LEADS = gql`
  mutation WaImportUserLeads($file_base64: String!) {
    waImportUserLeads(file_base64: $file_base64) {
      imported
      duplicates
      skipped
    }
  }
`;
