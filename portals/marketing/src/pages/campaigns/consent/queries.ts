import { gql } from '@apollo/client';

export const CONSENT_CHANNELS = ['EMAIL', 'WHATSAPP'] as const;
export type ConsentChannel = (typeof CONSENT_CHANNELS)[number];

/** Where an answer the team writes down was given. */
export const PROOF_SOURCES = ['FORM', 'EVENT', 'IN_PERSON', 'PHONE_CALL', 'CHAT', 'EMAIL_REPLY', 'OTHER'] as const;
export type ProofSource = (typeof PROOF_SOURCES)[number];

/** The address somebody asked about. */
export interface AskedAddress {
  channel: ConsentChannel;
  address: string;
}

export interface AddressConsentEntry {
  agreed: boolean;
  trigger: string;
  source: string;
  wording: string;
  proof_source: ProofSource | null;
  proof: string;
  recorded_by_name: string;
  created_at: string;
}

export interface AddressConsent extends AskedAddress {
  agreed: boolean;
  opted_out: boolean;
  do_not_campaign: boolean;
  history: AddressConsentEntry[];
}

export interface RecordConsentInput extends AskedAddress {
  agreed: boolean;
  proof_source: ProofSource;
  proof: string;
}

const ADDRESS_CONSENT_FIELDS = gql`
  fragment AddressConsentFields on AddressConsent {
    channel
    address
    agreed
    opted_out
    do_not_campaign
    history {
      agreed
      trigger
      source
      wording
      proof_source
      proof
      recorded_by_name
      created_at
    }
  }
`;

export const ADDRESS_CONSENT = gql`
  query AddressConsent($channel: ConsentAddressChannel!, $address: String!) {
    addressConsent(channel: $channel, address: $address) {
      ...AddressConsentFields
    }
  }
  ${ADDRESS_CONSENT_FIELDS}
`;

export const RECORD_ADDRESS_CONSENT = gql`
  mutation RecordAddressConsent($input: RecordConsentInput!) {
    recordAddressConsent(input: $input) {
      ...AddressConsentFields
    }
  }
  ${ADDRESS_CONSENT_FIELDS}
`;
