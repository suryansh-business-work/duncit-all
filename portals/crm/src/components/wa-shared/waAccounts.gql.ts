import { gql } from '@apollo/client';
import type { WaConnection, WaEngineOption } from '@duncit/gql-types';

/** CRM › WhatsApp: the linked accounts, read by the Lead Generator, the composer, bulk sends and the limits. */

const ACCOUNT_FIELDS = gql`
  fragment WaAccountFields on WaConnection {
    id
    status
    phone
    name
    is_linked
    engine
    last_error
    connected_at
  }
`;

/** Every account; `refresh` asks the gateway about each first. */
export const WA_ACCOUNTS = gql`
  ${ACCOUNT_FIELDS}
  query WaAccounts($refresh: Boolean) {
    waAccounts(refresh: $refresh) {
      ...WaAccountFields
    }
  }
`;

export const WA_QR = gql`
  query WaQr($account_id: ID) {
    waQr(account_id: $account_id) {
      qr_code
      status
    }
  }
`;

/** The engines an account can be linked on; Baileys, when this stack runs it, is the one that can create groups. */
export const WA_ENGINES = gql`
  query WaEngines {
    waEngines {
      id
      available
    }
  }
`;

/** A new free place; `engine` links it on that engine (the server's default when left out). */
export const WA_ADD_ACCOUNT = gql`
  ${ACCOUNT_FIELDS}
  mutation WaAddAccount($engine: String) {
    waAddAccount(engine: $engine) {
      ...WaAccountFields
    }
  }
`;

/** Starts an account's session; `restart` stops a stuck engine first. */
export const WA_CONNECT = gql`
  ${ACCOUNT_FIELDS}
  mutation WaConnect($restart: Boolean, $account_id: ID) {
    waConnect(restart: $restart, account_id: $account_id) {
      ...WaAccountFields
    }
  }
`;

export const WA_DISCONNECT = gql`
  ${ACCOUNT_FIELDS}
  mutation WaDisconnect($account_id: ID) {
    waDisconnect(account_id: $account_id) {
      ...WaAccountFields
    }
  }
`;

export const WA_LOGOUT = gql`
  ${ACCOUNT_FIELDS}
  mutation WaLogout($account_id: ID) {
    waLogout(account_id: $account_id) {
      ...WaAccountFields
    }
  }
`;

export const WA_CANCEL_LINKING = gql`
  mutation WaCancelLinking($account_id: ID) {
    waCancelLinking(account_id: $account_id)
  }
`;

export const WA_PAIRING_CODE = gql`
  mutation WaPairingCode($phone: String!, $account_id: ID) {
    waPairingCode(phone: $phone, account_id: $account_id)
  }
`;

export type WaAccount = Pick<WaConnection, 'id' | 'status' | 'phone' | 'name' | 'is_linked' | 'engine' | 'last_error' | 'connected_at'>;

export interface WaEnginesData {
  waEngines: Pick<WaEngineOption, 'id' | 'available'>[];
}

export interface WaAccountsData {
  waAccounts: WaAccount[];
}
