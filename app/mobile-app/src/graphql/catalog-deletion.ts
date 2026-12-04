import { gql } from '@/generated/graphql';

/**
 * Deleting a LIVE brand: the warning (running orders, open returns, the date
 * window), the request the Products team reviews, and withdrawing it. RN twin
 * of the Partner app's deletion-request/deletion.queries.
 */

export const CatalogDeletionPreviewDocument = gql(`
  query MobileCatalogDeletionPreview($kind: CatalogDeletionKind!, $targetId: ID!) {
    catalogDeletionPreview(kind: $kind, target_id: $targetId) {
      kind
      window {
        earliest
        latest
      }
      impact {
        open_orders
        open_returns
        orders {
          id
          order_no
          fulfilment_status
          created_at
          buyer_name
          total
          currency_symbol
          units
        }
        products {
          id
          product_name
          is_active
        }
      }
    }
  }
`);

export const CatalogDeletionRequestFragment = gql(`
  fragment MobileCatalogDeletionRequest on CatalogDeletionRequest {
    id
    kind
    brand_id
    product_id
    parent_id
    status
    scheduled_for
    blocked_reason
  }
`);

export const MyCatalogDeletionRequestsDocument = gql(`
  query MobileMyCatalogDeletionRequests($brandId: ID) {
    myCatalogDeletionRequests(brand_id: $brandId) {
      ...MobileCatalogDeletionRequest
    }
  }
`);

export const RequestCatalogDeletionDocument = gql(`
  mutation MobileRequestCatalogDeletion($input: RequestCatalogDeletionInput!) {
    requestCatalogDeletion(input: $input) {
      ...MobileCatalogDeletionRequest
    }
  }
`);

export const WithdrawCatalogDeletionDocument = gql(`
  mutation MobileWithdrawCatalogDeletion($id: ID!) {
    withdrawCatalogDeletion(id: $id) {
      ...MobileCatalogDeletionRequest
    }
  }
`);
