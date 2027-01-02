import { gql } from '@apollo/client';
import type { TicketStatus } from './tickets';

/** The E-commerce queue: tickets that name a bought pod-shop item. */
export const ITEM_TICKETS = gql`
  query SupportItemTickets(
    $search: String
    $page: Int
    $page_size: Int
    $sort_by: String
    $sort_dir: String
    $filters: [TableFilterInput!]
  ) {
    tickets(
      order_items_only: true
      search: $search
      page: $page
      page_size: $page_size
      sort_by: $sort_by
      sort_dir: $sort_dir
      filters: $filters
    ) {
      items {
        id
        ticket_no
        status
        last_message_at
        created_at
        user {
          id
          name
        }
        order_item {
          order_no
          name
          variant_label
          brand_name
          issue_type
        }
      }
      total
    }
  }
`;

export const ITEM_TICKET_COUNTS = gql`
  query SupportItemTicketCounts {
    open: tickets(order_items_only: true, status: OPEN, page_size: 1) {
      total
    }
    pending: tickets(order_items_only: true, status: PENDING, page_size: 1) {
      total
    }
    resolved: tickets(order_items_only: true, status: RESOLVED, page_size: 1) {
      total
    }
    closed: tickets(order_items_only: true, status: CLOSED, page_size: 1) {
      total
    }
  }
`;

export type ItemIssueType = 'DAMAGED' | 'DEFECTIVE' | 'WRONG_ITEM' | 'MISSING_PARTS' | 'OTHER';

export const ITEM_ISSUE_TYPE_KEYS: Readonly<Record<ItemIssueType, string>> = {
  DAMAGED: 'support.ecommerce.typeDamaged',
  DEFECTIVE: 'support.ecommerce.typeDefective',
  WRONG_ITEM: 'support.ecommerce.typeWrongItem',
  MISSING_PARTS: 'support.ecommerce.typeMissingParts',
  OTHER: 'support.ecommerce.typeOther',
};

export interface ItemTicketRow {
  id: string;
  ticket_no: string;
  status: TicketStatus;
  last_message_at: string;
  created_at: string;
  user: { id: string; name: string };
  order_item: {
    order_no: string;
    name: string;
    variant_label: string;
    brand_name: string;
    issue_type: ItemIssueType;
  };
}

export interface ItemTicketPage {
  items: ItemTicketRow[];
  total: number;
}

export type ItemTicketCounts = Record<'open' | 'pending' | 'resolved' | 'closed', { total: number }>;

export interface TicketOrderItem {
  order_id: string;
  order_no: string;
  product_id: string;
  variant_id: string;
  name: string;
  variant_label: string;
  image_url: string;
  qty: number;
  unit_cost: number;
  currency_symbol: string;
  brand_name: string;
  issue_type: ItemIssueType;
  order: {
    fulfilment_status: string;
    fulfilment_method: string;
    currency_symbol: string;
    total: number;
    payment_ref: string;
    courier_name: string;
    awb: string;
    placed_at: string;
    delivered_at: string | null;
  } | null;
}
