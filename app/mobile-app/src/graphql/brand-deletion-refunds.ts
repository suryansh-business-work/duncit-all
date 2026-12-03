import { gql } from '@/generated/graphql';

/**
 * Brand Studio → Deletion Refunds: the buyers refunded because a brand or a
 * product was deleted with "cancel all running orders now and refund buyers in
 * full" — one row per cancelled order (server-scoped to the partner's brands).
 * RN twin of the Partner app's MY_DELETION_REFUNDS_TABLE.
 */
export const BrandDeletionRefundsDocument = gql(`
  query MobileBrandDeletionRefunds($query: TableQueryInput, $brandId: ID) {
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
`);
