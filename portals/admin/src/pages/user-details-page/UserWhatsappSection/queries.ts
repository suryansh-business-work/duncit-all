import { gql } from '@apollo/client';
import type { WaMessageLogRow } from '@duncit/gql-types';

/** Admin › Users › WhatsApp: every template message sent, skipped or failed for this person. */
export type UserWhatsappRow = Pick<WaMessageLogRow, 'id' | 'event_key' | 'campaign' | 'destination' | 'status' | 'reason' | 'template_category' | 'created_at'>;

export const USER_WHATSAPP_MESSAGE_LOGS = gql`
  query AdminUserWhatsappMessageLogs($user_id: ID!, $query: TableQueryInput) {
    userWhatsappMessageLogs(user_id: $user_id, query: $query) {
      rows { id event_key campaign destination status reason template_category created_at }
      total
      page
      page_size
    }
  }
`;
