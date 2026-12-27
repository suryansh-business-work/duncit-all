import { gql, type TypedDocumentNode } from '@apollo/client';
import type { TicketStatus } from '../../lib/status';

export interface StoreTicketMessage {
  id: string;
  author: 'SHOPPER' | 'STAFF' | 'SYSTEM';
  /** Who on the team wrote it; blank for anyone else. */
  staff_name: string;
  body: string;
  created_at: string;
}

/** A shopper's question or problem, raised on the store and answered here. */
export interface StoreTicket {
  id: string;
  ticket_no: string;
  name: string;
  email: string;
  phone: string;
  is_guest: boolean;
  /** As the shopper typed it, which may match no order. */
  order_no: string;
  /** The order with that number, when there is one. */
  order_id: string | null;
  order_verified: boolean;
  subject: string;
  category: string;
  status: TicketStatus;
  can_reply: boolean;
  messages: StoreTicketMessage[];
  last_message_at: string;
  created_at: string;
}

export type StoreTicketRow = Omit<StoreTicket, 'messages' | 'can_reply' | 'order_verified'>;

const ROW_FIELDS = `
  id
  ticket_no
  name
  email
  phone
  is_guest
  order_no
  order_id
  subject
  category
  status
  last_message_at
  created_at
`;

const TICKET_FIELDS = `
  ${ROW_FIELDS}
  order_verified
  can_reply
  messages {
    id
    author
    staff_name
    body
    created_at
  }
`;

export const STORE_TICKETS_TABLE = gql`
  query StoreSupportTicketsTable($query: TableQueryInput) {
    storeSupportTicketsTable(query: $query) {
      total
      rows {
        ${ROW_FIELDS}
      }
    }
  }
`;

export const STORE_TICKET: TypedDocumentNode<{ storeSupportTicket: StoreTicket }, { id: string }> = gql`
  query StoreSupportTicket($id: ID!) {
    storeSupportTicket(id: $id) {
      ${TICKET_FIELDS}
    }
  }
`;

export const STORE_TICKETS_FOR_ORDER: TypedDocumentNode<{ storeSupportTicketsForOrder: StoreTicketRow[] }, { order_id: string }> = gql`
  query StoreSupportTicketsForOrder($order_id: ID!) {
    storeSupportTicketsForOrder(order_id: $order_id) {
      ${ROW_FIELDS}
    }
  }
`;

export const ANSWER_TICKET: TypedDocumentNode<{ storeAnswerSupportTicket: StoreTicket }, { id: string; message: string }> = gql`
  mutation StoreAnswerSupportTicket($id: ID!, $message: String!) {
    storeAnswerSupportTicket(id: $id, message: $message) {
      ${TICKET_FIELDS}
    }
  }
`;

export const SET_TICKET_STATUS: TypedDocumentNode<{ storeSetSupportTicketStatus: StoreTicket }, { id: string; status: TicketStatus }> = gql`
  mutation StoreSetSupportTicketStatus($id: ID!, $status: StoreSupportTicketStatus!) {
    storeSetSupportTicketStatus(id: $id, status: $status) {
      ${TICKET_FIELDS}
    }
  }
`;
