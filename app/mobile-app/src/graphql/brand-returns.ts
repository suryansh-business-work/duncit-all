import { gql } from '@/generated/graphql';

/**
 * Brand Studio → Product Returns: the buyers' Pod Shop returns on the partner's
 * own brands (server-scoped) and the steps each allows. Every mutation answers
 * with the same selection, so the open return is swapped in place. RN twin of
 * the Partner app's returns/returns.queries.
 */

export const BrandReturnFieldsFragment = gql(`
  fragment MobileBrandReturn on PodShopReturn {
    id
    return_no
    order_no
    buyer_name
    items {
      product_id
      variant_id
      name
      variant_label
      qty
      unit_cost
      image_url
    }
    reason
    comments
    status
    gross
    decision_note
    events {
      status
      note
      by
      at
    }
    pickup {
      awb
      courier_name
      status
      tracking_status
      last_error
    }
    refund {
      status
      amount
      coins
      error
    }
    created_at
  }
`);

export const BrandReturnsTableDocument = gql(`
  query MobileBrandReturnsTable($query: TableQueryInput) {
    podShopReturnsTable(query: $query) {
      total
      page_size
      rows {
        ...MobileBrandReturn
      }
    }
  }
`);

export const ApproveBrandReturnDocument = gql(`
  mutation MobileApproveBrandReturn($id: ID!, $note: String) {
    approvePodShopReturn(id: $id, note: $note) {
      ...MobileBrandReturn
    }
  }
`);

export const RejectBrandReturnDocument = gql(`
  mutation MobileRejectBrandReturn($id: ID!, $note: String!) {
    rejectPodShopReturn(id: $id, note: $note) {
      ...MobileBrandReturn
    }
  }
`);

export const RetryBrandReturnPickupDocument = gql(`
  mutation MobileRetryBrandReturnPickup($id: ID!) {
    retryPodShopReturnPickup(id: $id) {
      ...MobileBrandReturn
    }
  }
`);

export const MarkBrandReturnReceivedDocument = gql(`
  mutation MobileMarkBrandReturnReceived($id: ID!) {
    markPodShopReturnReceived(id: $id) {
      ...MobileBrandReturn
    }
  }
`);

export const RefundBrandReturnDocument = gql(`
  mutation MobileRefundBrandReturn($id: ID!) {
    refundPodShopReturn(id: $id) {
      ...MobileBrandReturn
    }
  }
`);

export const RetryBrandReturnRefundDocument = gql(`
  mutation MobileRetryBrandReturnRefund($id: ID!) {
    retryPodShopReturnRefund(id: $id) {
      ...MobileBrandReturn
    }
  }
`);
