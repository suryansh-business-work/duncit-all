import { gql, type TypedDocumentNode } from '@apollo/client';
import type { WhatsappActivity, WhatsappCommunication, WhatsappGroupActionRow, WaConnection } from '@duncit/gql-types';

/** Communications › WhatsApp: activity across every provider, and the linked numbers. Groups live in @duncit/whatsapp-groups. */

export type Activity = WhatsappActivity;
export type CommunicationRow = Pick<WhatsappCommunication, 'id' | 'provider' | 'recipient_kind' | 'destination_name' | 'destination' | 'text' | 'source' | 'trigger' | 'initiated_by_name' | 'status' | 'error' | 'created_at'>;
export type GroupActionRow = Pick<WhatsappGroupActionRow, 'id' | 'action' | 'group_name' | 'group_jid' | 'people_count' | 'source' | 'initiated_by_name' | 'ok' | 'error' | 'created_at'>;
export type Account = Pick<WaConnection, 'id' | 'status' | 'phone' | 'name' | 'is_linked' | 'last_error' | 'connected_at'>;

const TALLY = 'total sent delivered read failed skipped pending';

export const WHATSAPP_ACTIVITY: TypedDocumentNode<{ whatsappActivity: Activity }, { from?: string | null; to?: string | null }> = gql`
  query CommsWhatsappActivity($from: String, $to: String) {
    whatsappActivity(from: $from, to: $to) {
      from
      to
      totals { ${TALLY} cost }
      by_provider { provider ${TALLY} cost }
      by_channel { provider channel ${TALLY} cost }
      by_recipient { recipient_kind ${TALLY} }
      daily { day openwa aisensy }
      top_failures { reason provider count }
      group_actions { action count failed people }
      top_groups { group_jid group_name messages failed }
      top_senders { name messages }
    }
  }
`;

export const WHATSAPP_COMMUNICATIONS_TABLE = gql`
  query CommsWhatsappCommunications($query: TableQueryInput) {
    whatsappCommunicationsTable(query: $query) {
      rows { id provider recipient_kind destination_name destination text source trigger initiated_by_name status error created_at }
      total
      page
      page_size
    }
  }
`;

export const WHATSAPP_GROUP_ACTIONS_TABLE = gql`
  query CommsWhatsappGroupActions($query: TableQueryInput) {
    whatsappGroupActionsTable(query: $query) {
      rows { id action group_name group_jid people_count source initiated_by_name ok error created_at }
      total
      page
      page_size
    }
  }
`;

export const WA_ACCOUNTS: TypedDocumentNode<{ waAccounts: Account[] }, { refresh?: boolean }> = gql`
  query CommsWaAccounts($refresh: Boolean) {
    waAccounts(refresh: $refresh) { id status phone name is_linked last_error connected_at }
  }
`;
