import { gql, type ApolloCache, type TypedDocumentNode } from '@apollo/client';

/** The API's ticket categories; the store's form offers the four a shopper can tell apart. */
export type SupportTicketCategory = 'GENERAL' | 'PAYMENT' | 'BOOKING' | 'SAFETY' | 'TECHNICAL' | 'OTHER';

export interface StoreSupportTicketInput {
  name: string;
  email: string;
  phone?: string | null;
  subject: string;
  category?: SupportTicketCategory | null;
  message: string;
  /** The order it is about, when there is one. */
  order_no?: string | null;
  /** A guest's key to that order. */
  access_key?: string;
}

/** OPEN waits on the store's team, PENDING on the shopper. */
export type StoreTicketStatus = 'OPEN' | 'PENDING' | 'RESOLVED' | 'CLOSED';

export interface StoreTicketMessage {
  id: string;
  author: 'SHOPPER' | 'STAFF' | 'SYSTEM';
  body: string;
  created_at: string;
}

export interface StoreTicket {
  id: string;
  ticket_no: string;
  order_no: string;
  subject: string;
  status: StoreTicketStatus;
  /** False once it is closed. */
  can_reply: boolean;
  messages: StoreTicketMessage[];
  last_message_at: string;
}

const TICKET_FIELDS = `
  id
  ticket_no
  order_no
  subject
  status
  can_reply
  messages { id author body created_at }
  last_message_at
`;

/** After a ticket is raised: the lists read before it are out of date, so any on screen reads again. */
export function forgetTickets(cache: ApolloCache): void {
  cache.evict({ id: 'ROOT_QUERY', fieldName: 'storeMySupportTickets' });
  cache.evict({ id: 'ROOT_QUERY', fieldName: 'storeOrderSupportTickets' });
}

/** Every ticket of the signed-in shopper, latest activity first. */
export const MY_TICKETS: TypedDocumentNode<{ storeMySupportTickets: StoreTicket[] }> = gql`
  query EcommStoreMyTickets {
    storeMySupportTickets { ${TICKET_FIELDS} }
  }
`;

export const ORDER_TICKETS: TypedDocumentNode<{ storeOrderSupportTickets: StoreTicket[] }, { order_no: string; access_key?: string }> = gql`
  query EcommStoreOrderTickets($order_no: String!, $access_key: String) {
    storeOrderSupportTickets(order_no: $order_no, access_key: $access_key) { ${TICKET_FIELDS} }
  }
`;

export const REPLY_TICKET: TypedDocumentNode<{ storeReplySupportTicket: StoreTicket }, { id: string; message: string; access_key?: string }> = gql`
  mutation EcommStoreReplyTicket($id: ID!, $message: String!, $access_key: String) {
    storeReplySupportTicket(id: $id, message: $message, access_key: $access_key) { ${TICKET_FIELDS} }
  }
`;

export const SUPPORT_TICKET: TypedDocumentNode<
  { storeCreateSupportTicket: { ticket_no: string } },
  { input: StoreSupportTicketInput }
> = gql`
  mutation EcommStoreCreateSupportTicket($input: StoreSupportTicketInput!) {
    storeCreateSupportTicket(input: $input) {
      ticket_no
    }
  }
`;
