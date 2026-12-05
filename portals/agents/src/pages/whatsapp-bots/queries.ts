import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  AisensyNumber,
  AisensyNumberCheck,
  MutationPauseWhatsappBotChatArgs,
  MutationReleaseWhatsappBotChatArgs,
  MutationSaveAisensyNumberArgs,
  MutationSetWhatsappBotNumbersArgs,
  WaConnection,
  WaEngineOption,
  WhatsappBotEvent,
  WhatsappBotMcpCall,
  WhatsappBotNumber,
  WhatsappBotOnNumber,
  WhatsappBotProvider,
  WhatsappBotSession,
} from '@duncit/gql-types';

/** Agents › WhatsApp Bots: a provider's numbers, sessions, logs and the OpenWA linking step. */

export type BotOnNumber = Pick<WhatsappBotOnNumber, 'id' | 'name' | 'status' | 'test_mode'>;
export type NumberRow = Pick<WhatsappBotNumber, 'key' | 'label' | 'phone' | 'status' | 'ready' | 'engine' | 'webhook_url'> & { bots: BotOnNumber[] };
export interface BotNumbersData {
  whatsappBotNumbers: { provider: WhatsappBotProvider; events_enabled: boolean; webhook_secret_set: boolean; numbers: NumberRow[] };
}
export type AisensyRow = Pick<AisensyNumber, 'key' | 'label' | 'phone' | 'project_id' | 'has_api_key' | 'has_project_key' | 'is_default'>;
export type CheckResult = Pick<AisensyNumberCheck, 'key' | 'phone' | 'name' | 'quality' | 'tier' | 'status' | 'balance' | 'currency'>;
export type SessionRow = Pick<
  WhatsappBotSession,
  'id' | 'flow_id' | 'flow_name' | 'account_key' | 'mode' | 'status' | 'contact_name' | 'contact_phone' | 'message_count' | 'last_message' | 'updated_at'
>;
export type EventRow = Pick<WhatsappBotEvent, 'id' | 'account_key' | 'contact_key' | 'type' | 'reason' | 'flow_name' | 'text' | 'detail' | 'created_at'>;
export type McpCallRow = Pick<
  WhatsappBotMcpCall,
  'id' | 'tool' | 'status' | 'risk' | 'client_name' | 'user_email' | 'reason' | 'args_preview' | 'error_message' | 'duration_ms' | 'created_at'
>;
export type WaAccount = Pick<WaConnection, 'id' | 'status' | 'phone' | 'name' | 'is_linked' | 'engine' | 'last_error'>;

export const AGENTS_BOT_NUMBERS: TypedDocumentNode<BotNumbersData, { provider: WhatsappBotProvider }> = gql`
  query AgentsWhatsappBotNumbers($provider: WhatsappBotProvider!) {
    whatsappBotNumbers(provider: $provider) {
      provider
      events_enabled
      webhook_secret_set
      numbers {
        key
        label
        phone
        status
        ready
        engine
        webhook_url
        bots { id name status test_mode }
      }
    }
  }
`;

export const AGENTS_AISENSY_NUMBERS: TypedDocumentNode<{ aisensyNumbers: AisensyRow[] }, Record<string, never>> = gql`
  query AgentsAisensyNumbers {
    aisensyNumbers { key label phone project_id has_api_key has_project_key is_default }
  }
`;

export const AGENTS_SAVE_AISENSY_NUMBER: TypedDocumentNode<{ saveAisensyNumber: AisensyRow }, MutationSaveAisensyNumberArgs> = gql`
  mutation AgentsSaveAisensyNumber($input: SaveAisensyNumberInput!) {
    saveAisensyNumber(input: $input) { key label phone project_id has_api_key has_project_key is_default }
  }
`;

export const AGENTS_REMOVE_AISENSY_NUMBER: TypedDocumentNode<{ removeAisensyNumber: boolean }, { key: string }> = gql`
  mutation AgentsRemoveAisensyNumber($key: ID!) {
    removeAisensyNumber(key: $key)
  }
`;

export const AGENTS_CHECK_AISENSY_NUMBER: TypedDocumentNode<{ checkAisensyNumber: CheckResult }, { key: string }> = gql`
  mutation AgentsCheckAisensyNumber($key: ID!) {
    checkAisensyNumber(key: $key) { key phone name quality tier status balance currency }
  }
`;

/** The numbers one bot is switched on for right now, read just before a toggle changes them. */
export const AGENTS_FLOW_NUMBERS: TypedDocumentNode<{ automationFlow: { id: string; numbers: string[] } | null }, { id: string }> = gql`
  query AgentsBotFlowNumbers($id: ID!) {
    automationFlow(id: $id) { id numbers }
  }
`;

export const AGENTS_SET_BOT_NUMBERS: TypedDocumentNode<{ setWhatsappBotNumbers: { id: string; numbers: string[]; status: string } }, MutationSetWhatsappBotNumbersArgs> = gql`
  mutation AgentsSetWhatsappBotNumbers($flow_id: ID!, $numbers: [String!]!) {
    setWhatsappBotNumbers(flow_id: $flow_id, numbers: $numbers) { id numbers status }
  }
`;

export const AGENTS_PAUSE_CHAT: TypedDocumentNode<{ pauseWhatsappBotChat: string }, MutationPauseWhatsappBotChatArgs> = gql`
  mutation AgentsPauseWhatsappBotChat($provider: WhatsappBotProvider!, $account_key: String!, $contact: String!, $hours: Int!, $reason: String) {
    pauseWhatsappBotChat(provider: $provider, account_key: $account_key, contact: $contact, hours: $hours, reason: $reason)
  }
`;

export const AGENTS_RELEASE_CHAT: TypedDocumentNode<{ releaseWhatsappBotChat: boolean }, MutationReleaseWhatsappBotChatArgs> = gql`
  mutation AgentsReleaseWhatsappBotChat($provider: WhatsappBotProvider!, $account_key: String!, $contact: String!) {
    releaseWhatsappBotChat(provider: $provider, account_key: $account_key, contact: $contact)
  }
`;

export const AGENTS_BOT_SESSIONS = gql`
  query AgentsWhatsappBotSessions($provider: WhatsappBotProvider!, $query: TableQueryInput) {
    whatsappBotSessionsTable(provider: $provider, query: $query) {
      rows { id flow_id flow_name account_key mode status contact_name contact_phone message_count last_message updated_at }
      total
      page
      page_size
    }
  }
`;

export const AGENTS_BOT_EVENTS = gql`
  query AgentsWhatsappBotEvents($provider: WhatsappBotProvider!, $query: TableQueryInput) {
    whatsappBotEventsTable(provider: $provider, query: $query) {
      rows { id account_key contact_key type reason flow_name text detail created_at }
      total
      page
      page_size
    }
  }
`;

export const AGENTS_BOT_MCP_CALLS = gql`
  query AgentsWhatsappBotMcpCalls($query: TableQueryInput) {
    whatsappBotMcpCallsTable(query: $query) {
      rows { id tool status risk client_name user_email reason args_preview error_message duration_ms created_at }
      total
      page
      page_size
    }
  }
`;

/** Every linked account, each asked of the gateway first: what Refresh statuses sends. */
export const AGENTS_WA_ACCOUNTS: TypedDocumentNode<{ waAccounts: WaAccount[] }, { refresh: boolean }> = gql`
  query AgentsWaAccounts($refresh: Boolean) {
    waAccounts(refresh: $refresh) { id status phone name is_linked engine last_error }
  }
`;

export const AGENTS_WA_ENGINES: TypedDocumentNode<{ waEngines: Pick<WaEngineOption, 'id' | 'available'>[] }, Record<string, never>> = gql`
  query AgentsWaEngines {
    waEngines { id available }
  }
`;

/** The account being linked, its status asked of the gateway on every poll. */
export const AGENTS_WA_STATUS: TypedDocumentNode<{ waStatus: WaAccount }, { account_id: string }> = gql`
  query AgentsWaStatus($account_id: ID) {
    waStatus(account_id: $account_id) { id status phone name is_linked engine last_error }
  }
`;

export const AGENTS_WA_QR: TypedDocumentNode<{ waQr: { qr_code: string | null; status: string } }, { account_id: string }> = gql`
  query AgentsWaQr($account_id: ID) {
    waQr(account_id: $account_id) { qr_code status }
  }
`;

export const AGENTS_WA_ADD_ACCOUNT: TypedDocumentNode<{ waAddAccount: WaAccount }, { engine?: string | null }> = gql`
  mutation AgentsWaAddAccount($engine: String) {
    waAddAccount(engine: $engine) { id status phone name is_linked engine last_error }
  }
`;

export const AGENTS_WA_CONNECT: TypedDocumentNode<{ waConnect: WaAccount }, { account_id: string; restart: boolean }> = gql`
  mutation AgentsWaConnect($restart: Boolean, $account_id: ID) {
    waConnect(restart: $restart, account_id: $account_id) { id status phone name is_linked engine last_error }
  }
`;

export const AGENTS_WA_PAIRING_CODE: TypedDocumentNode<{ waPairingCode: string }, { phone: string; account_id: string }> = gql`
  mutation AgentsWaPairingCode($phone: String!, $account_id: ID) {
    waPairingCode(phone: $phone, account_id: $account_id)
  }
`;

export const AGENTS_WA_DISCONNECT: TypedDocumentNode<{ waDisconnect: WaAccount }, { account_id: string }> = gql`
  mutation AgentsWaDisconnect($account_id: ID) {
    waDisconnect(account_id: $account_id) { id status phone name is_linked engine last_error }
  }
`;

export const AGENTS_WA_CANCEL_LINKING: TypedDocumentNode<{ waCancelLinking: boolean }, { account_id: string }> = gql`
  mutation AgentsWaCancelLinking($account_id: ID) {
    waCancelLinking(account_id: $account_id)
  }
`;
