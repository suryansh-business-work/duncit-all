import { gql, type TypedDocumentNode } from '@apollo/client';
import type { DeskPage, DeskTableQuery } from '../brand-studio-shared/useDeskTable';

/**
 * Brand Studio → Product Returns: the returns buyers raised on the partner's
 * brands and each step of one — approve or reject, retry the pickup, mark the
 * goods received, refund. Server-scoped to the brand owner. Native twin:
 * graphql/brand-returns.
 */

export interface BrandReturn {
  id: string;
  return_no: string;
  order_no: string;
  buyer_name: string;
  items: Array<{
    product_id: string;
    variant_id: string | null;
    name: string;
    variant_label: string | null;
    qty: number;
    unit_cost: number;
    image_url: string | null;
  }>;
  reason: string;
  comments: string;
  status: string;
  gross: number;
  decision_note: string;
  events: Array<{ status: string; note: string | null; by: string | null; at: string }>;
  pickup: { awb: string; courier_name: string; status: string; tracking_status: string; last_error: string | null };
  refund: { status: string; amount: number; coins: number; error: string | null };
  created_at: string;
}

const BRAND_RETURN = gql`
  fragment MwebBrandReturn on PodShopReturn {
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
`;

export const BRAND_RETURNS_TABLE: TypedDocumentNode<{ podShopReturnsTable: DeskPage<BrandReturn> }, { query: DeskTableQuery }> = gql`
  query MwebBrandReturnsTable($query: TableQueryInput) {
    podShopReturnsTable(query: $query) {
      total
      page_size
      rows {
        ...MwebBrandReturn
      }
    }
  }
  ${BRAND_RETURN}
`;

export const APPROVE_BRAND_RETURN: TypedDocumentNode<{ approvePodShopReturn: BrandReturn }, { id: string; note: string | null }> = gql`
  mutation MwebApproveBrandReturn($id: ID!, $note: String) {
    approvePodShopReturn(id: $id, note: $note) {
      ...MwebBrandReturn
    }
  }
  ${BRAND_RETURN}
`;

export const REJECT_BRAND_RETURN: TypedDocumentNode<{ rejectPodShopReturn: BrandReturn }, { id: string; note: string }> = gql`
  mutation MwebRejectBrandReturn($id: ID!, $note: String!) {
    rejectPodShopReturn(id: $id, note: $note) {
      ...MwebBrandReturn
    }
  }
  ${BRAND_RETURN}
`;

export const RETRY_BRAND_RETURN_PICKUP: TypedDocumentNode<{ retryPodShopReturnPickup: BrandReturn }, { id: string }> = gql`
  mutation MwebRetryBrandReturnPickup($id: ID!) {
    retryPodShopReturnPickup(id: $id) {
      ...MwebBrandReturn
    }
  }
  ${BRAND_RETURN}
`;

export const MARK_BRAND_RETURN_RECEIVED: TypedDocumentNode<{ markPodShopReturnReceived: BrandReturn }, { id: string }> = gql`
  mutation MwebMarkBrandReturnReceived($id: ID!) {
    markPodShopReturnReceived(id: $id) {
      ...MwebBrandReturn
    }
  }
  ${BRAND_RETURN}
`;

export const REFUND_BRAND_RETURN: TypedDocumentNode<{ refundPodShopReturn: BrandReturn }, { id: string }> = gql`
  mutation MwebRefundBrandReturn($id: ID!) {
    refundPodShopReturn(id: $id) {
      ...MwebBrandReturn
    }
  }
  ${BRAND_RETURN}
`;

export const RETRY_BRAND_RETURN_REFUND: TypedDocumentNode<{ retryPodShopReturnRefund: BrandReturn }, { id: string }> = gql`
  mutation MwebRetryBrandReturnRefund($id: ID!) {
    retryPodShopReturnRefund(id: $id) {
      ...MwebBrandReturn
    }
  }
  ${BRAND_RETURN}
`;
