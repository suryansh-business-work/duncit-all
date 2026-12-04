import { gql, type TypedDocumentNode } from '@apollo/client';
import type { DeskPage, DeskTableQuery } from '../brand-studio-shared/useDeskTable';

/**
 * Brand Studio → Deletion Refunds: orders cancelled because a brand or product
 * was deleted, with the refund each buyer got. Server-scoped to the brand
 * owner. Native twin: graphql/brand-deletion-refunds.
 */

export interface DeletionRefundRow {
  id: string;
  order_no: string;
  buyer_name: string;
  brand_name: string;
  currency_symbol: string | null;
  total: number;
  cancelled_at: string | null;
  deletion_request_no: string | null;
  line_items: Array<{ name: string; qty: number }>;
  refund: {
    status: string;
    amount: number;
    coins: number;
    razorpay_refund_id: string | null;
    refunded_at: string | null;
    error: string | null;
  };
}

export const BRAND_DELETION_REFUNDS: TypedDocumentNode<
  { myDeletionRefundsTable: DeskPage<DeletionRefundRow> },
  { query: DeskTableQuery; brandId: string | null }
> = gql`
  query MwebBrandDeletionRefunds($query: TableQueryInput, $brandId: ID) {
    myDeletionRefundsTable(query: $query, brand_id: $brandId) {
      total
      page_size
      rows {
        id
        order_no
        buyer_name
        brand_name
        currency_symbol
        total
        cancelled_at
        deletion_request_no
        line_items {
          name
          qty
        }
        refund {
          status
          amount
          coins
          razorpay_refund_id
          refunded_at
          error
        }
      }
    }
  }
`;
