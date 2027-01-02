import { gql } from '@/generated/graphql';

/** Every payment of the signed-in buyer — My Orders matches them to its
 * checkouts. RN twin of mWeb's MY_CHECKOUT_PAYMENTS. */
export const MyCheckoutPaymentsDocument = gql(`
  query MobileMyCheckoutPayments {
    myPayments {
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
  }
`);

/** One of the buyer's own payments — the checkout behind an order's screen. */
export const MyCheckoutPaymentDocument = gql(`
  query MobileMyCheckoutPayment($id: ID!) {
    myPayment(payment_doc_id: $id) {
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
  }
`);

/** The buyer's orders, thinly, to find the others paid with the one on screen. */
export const MyCheckoutShipmentsDocument = gql(`
  query MobileMyCheckoutShipments {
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
`);
