import { gql } from '@apollo/client';

const CONNECTION_FIELDS = gql`
  fragment WaConnectionFields on WaConnection {
    base_url
    session_id
    has_api_key
    status
    phone
    last_error
    connected_at
  }
`;

export const WA_CONNECTION = gql`
  ${CONNECTION_FIELDS}
  query WaConnection {
    waConnection {
      ...WaConnectionFields
    }
  }
`;

export const WA_STATUS = gql`
  ${CONNECTION_FIELDS}
  query WaStatus {
    waStatus {
      ...WaConnectionFields
    }
  }
`;

export const WA_QR = gql`
  query WaQr {
    waQr {
      qr_code
      status
    }
  }
`;

export const WA_SAVE_CONFIG = gql`
  ${CONNECTION_FIELDS}
  mutation WaSaveConfig($input: WaConfigInput!) {
    waSaveConfig(input: $input) {
      ...WaConnectionFields
    }
  }
`;

/**
 * Mints a key on the gateway with the server's master key and saves it. The plaintext key
 * is not selected: the browser never needs it, the server keeps it.
 */
export const WA_GENERATE_API_KEY = gql`
  ${CONNECTION_FIELDS}
  mutation WaGenerateApiKey($base_url: String) {
    waGenerateApiKey(base_url: $base_url) {
      connection {
        ...WaConnectionFields
      }
    }
  }
`;

/** Starts the session; `restart` stops a stuck engine first. */
export const WA_CONNECT = gql`
  ${CONNECTION_FIELDS}
  mutation WaConnect($restart: Boolean) {
    waConnect(restart: $restart) {
      ...WaConnectionFields
    }
  }
`;

export const WA_DISCONNECT = gql`
  ${CONNECTION_FIELDS}
  mutation WaDisconnect {
    waDisconnect {
      ...WaConnectionFields
    }
  }
`;

export interface WaConnection {
  base_url: string;
  session_id: string;
  has_api_key: boolean;
  status: 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'ERROR';
  phone?: string | null;
  last_error?: string | null;
  connected_at?: string | null;
}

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
