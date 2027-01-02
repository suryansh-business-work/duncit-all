import { gql } from '@apollo/client';

/** The signed-in buyer's product orders for one pod (add-on products they
 * bought at checkout), with fulfilment + tracking. */
export const MY_PRODUCT_ORDERS_FOR_POD = gql`
  query MyProductOrdersForPod($podId: ID!) {
    myProductOrdersForPod(pod_doc_id: $podId) {
      id
      order_no
      fulfilment_method
      fulfilment_status
      currency_symbol
      items_total
      total
      pickup_ref
      pickup_location_id
      created_at
      delivered_at
      cancelled_at
      cancel_reason
      refund {
        status
        amount
        coins
        refunded_at
      }
      returnable {
        product_id
        variant_id
        returnable_qty
        returnable_until
      }
      line_items {
        product_id
        brand_id
        brand_name
        variant_id
        variant_label
        name
        image_url
        qty
        unit_cost
        gross
      }
      shipping_address {
        name
        line1
        city
        state
        pincode
      }
      shiprocket {
        awb
        courier_name
        tracking_status
        label_url
        etd
      }
      tracking_events {
        status
        location
        note
        at
      }
    }
  }
`;

/** Every product order the signed-in buyer has placed, across all pods —
 * the "My Product Order History" page (newest first). */
export const MY_PRODUCT_ORDERS = gql`
  query MyProductOrders {
    myProductOrders {
      id
      order_no
      payment_id
      fulfilment_method
      fulfilment_status
      currency_symbol
      items_total
      total
      pickup_ref
      pickup_location_id
      created_at
      delivered_at
      cancelled_at
      cancel_reason
      refund {
        status
        amount
        coins
        refunded_at
      }
      returnable {
        product_id
        variant_id
        returnable_qty
        returnable_until
      }
      pod {
        id
        pod_title
      }
      line_items {
        product_id
        brand_id
        brand_name
        variant_id
        variant_label
        name
        image_url
        qty
        unit_cost
        gross
      }
      shipping_address {
        name
        line1
        city
        state
        pincode
      }
      shiprocket {
        awb
        courier_name
        tracking_status
        label_url
        etd
      }
      tracking_events {
        status
        location
        note
        at
      }
    }
  }
`;


/**
 * The order shapes this page reads.
 *
 * Everything that DECIDES anything — the status vocabulary, the ladder per
 * fulfilment method, the labels — lives in @duncit/utils, because the native
 * app and the Products portal render the same order and the three copies had
 * drifted apart on which states a ladder even contains.
 */
export type { FulfilmentMethod, FulfilmentStatus, TimelineStep } from '@duncit/utils';
export { trackingUrl } from '@duncit/utils';

export interface ProductOrderLine {
  product_id: string;
  /** Null for Duncit's own product. */
  brand_id?: string | null;
  brand_name?: string | null;
  variant_id?: string;
  variant_label?: string;
  name: string;
  image_url: string;
  qty: number;
  unit_cost: number;
  gross: number;
}

export type OrderRefundStatus = 'NONE' | 'PENDING' | 'PROCESSED' | 'RECORDED' | 'FAILED';

export interface OrderRefund {
  status: OrderRefundStatus;
  amount: number;
  coins: number;
  refunded_at: string | null;
}

export interface ReturnableLine {
  product_id: string;
  variant_id: string;
  returnable_qty: number;
  /** Null when the product was not returnable when bought. */
  returnable_until: string | null;
}

export interface ProductOrder {
  id: string;
  order_no: string;
  /** The checkout this order was paid in — on the all-orders history query. */
  payment_id?: string;
  fulfilment_method: 'SHIP' | 'PICKUP';
  fulfilment_status: string;
  currency_symbol: string;
  items_total: number;
  total: number;
  pickup_ref: string;
  pickup_location_id: string;
  created_at: string;
  delivered_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string;
  /** Money going back after a cancellation. */
  refund: OrderRefund;
  /** Pod shop only: what the buyer may still return, line by line. */
  returnable: ReturnableLine[];
  /** Present on the all-orders history query only. */
  pod?: { id: string; pod_title: string } | null;
  line_items: ProductOrderLine[];
  shipping_address: {
    name: string;
    line1: string;
    city: string;
    state: string;
    pincode: string;
  } | null;
  shiprocket: {
    awb: string;
    courier_name: string;
    tracking_status: string;
    label_url: string;
    /** The courier's delivery estimate, as it phrased it — '' when it gave none. */
    etd?: string;
  };
  tracking_events: Array<{ status: string; location: string; note: string; at: string }>;
}
