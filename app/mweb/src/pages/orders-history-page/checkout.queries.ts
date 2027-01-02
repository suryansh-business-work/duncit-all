import { gql, type TypedDocumentNode } from '@apollo/client';
import type { CheckoutPaymentView } from '@duncit/utils';
import type { ProductOrder } from '../pod-history-page/productOrders';

/** The buyer's own payment behind a checkout. Native twin: graphql/checkout-orders. */
export type CheckoutPayment = CheckoutPaymentView & { id: string };

const PAYMENT_FIELDS = gql`
  fragment CheckoutPaymentFields on Payment {
    id
    payment_id
    razorpay_payment_id
    gateway
    status
    target_type
    total
    coins_redeemed
    coupon_discount
    currency_symbol
    invoice_no
    paid_at
  }
`;

/** Every payment of the signed-in buyer — My Orders matches them to its checkouts. */
export const MY_CHECKOUT_PAYMENTS: TypedDocumentNode<{ myPayments: CheckoutPayment[] }> = gql`
  query MyCheckoutPayments {
    myPayments {
      ...CheckoutPaymentFields
    }
  }
  ${PAYMENT_FIELDS}
`;

/** One of the buyer's own payments — the checkout behind an order's page. */
export const MY_CHECKOUT_PAYMENT: TypedDocumentNode<{ myPayment: CheckoutPayment | null }, { id: string }> = gql`
  query MyCheckoutPayment($id: ID!) {
    myPayment(payment_doc_id: $id) {
      ...CheckoutPaymentFields
    }
  }
  ${PAYMENT_FIELDS}
`;

/** A shipment as an order's page lists its siblings. */
export type CheckoutShipment = Pick<
  ProductOrder,
  | 'id'
  | 'order_no'
  | 'payment_id'
  | 'fulfilment_method'
  | 'fulfilment_status'
  | 'delivered_at'
  | 'cancelled_at'
  | 'refund'
> & {
  line_items: Array<{ name: string; qty: number; brand_id: string | null; brand_name: string | null }>;
  shiprocket: { etd: string };
};

/**
 * The buyer's orders, thinly, to find the others paid with this one. Read with
 * `no-cache`: it selects less of `line_items` and `shiprocket` than the order's
 * own page, and writing it to the cache would strip what that page holds.
 */
export const MY_CHECKOUT_SHIPMENTS: TypedDocumentNode<{ myProductOrders: CheckoutShipment[] }> = gql`
  query MyCheckoutShipments {
    myProductOrders {
      id
      order_no
      payment_id
      fulfilment_method
      fulfilment_status
      delivered_at
      cancelled_at
      refund {
        status
        amount
        coins
        refunded_at
      }
      line_items {
        name
        qty
        brand_id
        brand_name
      }
      shiprocket {
        etd
      }
    }
  }
`;
