import { gql, type TypedDocumentNode } from '@apollo/client';
import type { DeskPage, DeskTableQuery } from '../brand-studio-shared/useDeskTable';

/**
 * Brand Studio → Your Brands: the partner's own brands (Partner Brand — never
 * the ecomm.duncit.com store), pausing, deleting, and the deletion request a
 * live brand goes through. Server-scoped to the signed-in partner. Native
 * twins: graphql/brand-list and graphql/catalog-deletion.
 */

export interface BrandListRow {
  id: string;
  brand_no: string;
  brand_name: string;
  logo_url: string | null;
  tagline: string | null;
  product_categories: string[];
  status: string;
  is_active: boolean | null;
  live: boolean;
  shipping_mode: string | null;
  updated_at: string;
  completion: { percent: number } | null;
  integrations: {
    shiprocket: { connected: boolean } | null;
    razorpay: { connected: boolean } | null;
  } | null;
}

export interface DeletionRequestRow {
  id: string;
  kind: string;
  brand_id: string;
  product_id: string | null;
  parent_id: string | null;
  status: string;
  scheduled_for: string;
  blocked_reason: string | null;
}

export interface DeletionPreview {
  kind: string;
  window: { earliest: string; latest: string };
  impact: {
    open_orders: number;
    open_returns: number;
    orders: Array<{
      id: string;
      order_no: string;
      fulfilment_status: string;
      created_at: string;
      buyer_name: string;
      total: number;
      currency_symbol: string | null;
      units: number;
    }>;
    products: Array<{ id: string; product_name: string; is_active: boolean }>;
  };
}

export const BRAND_LIST_ROW = gql`
  fragment MwebBrandListRow on EcommBrand {
    id
    brand_no
    brand_name
    logo_url
    tagline
    product_categories
    status
    is_active
    live
    shipping_mode
    updated_at
    completion {
      percent
    }
    integrations {
      shiprocket {
        connected
      }
      razorpay {
        connected
      }
    }
  }
`;

export const MY_BRANDS_TABLE: TypedDocumentNode<
  { myEcommBrandsTable: DeskPage<BrandListRow> },
  { query: DeskTableQuery }
> = gql`
  query MwebMyEcommBrandsTable($query: TableQueryInput) {
    myEcommBrandsTable(query: $query) {
      total
      page_size
      rows {
        ...MwebBrandListRow
      }
    }
  }
  ${BRAND_LIST_ROW}
`;

export const SET_MY_BRAND_ACTIVE: TypedDocumentNode<
  { setMyEcommBrandActive: { id: string; is_active: boolean } },
  { id: string; active: boolean }
> = gql`
  mutation MwebSetMyEcommBrandActive($id: ID!, $active: Boolean!) {
    setMyEcommBrandActive(brand_doc_id: $id, active: $active) {
      id
      is_active
    }
  }
`;

/** A brand still in setup is deleted outright; a live one goes through a deletion request. */
export const DELETE_MY_BRAND: TypedDocumentNode<{ deleteMyEcommBrand: boolean }, { id: string }> = gql`
  mutation MwebDeleteMyEcommBrand($id: ID!) {
    deleteMyEcommBrand(brand_doc_id: $id)
  }
`;

const DELETION_REQUEST = gql`
  fragment MwebCatalogDeletionRequest on CatalogDeletionRequest {
    id
    kind
    brand_id
    product_id
    parent_id
    status
    scheduled_for
    blocked_reason
  }
`;

export const MY_CATALOG_DELETION_REQUESTS: TypedDocumentNode<
  { myCatalogDeletionRequests: DeletionRequestRow[] },
  { brandId: string | null }
> = gql`
  query MwebMyCatalogDeletionRequests($brandId: ID) {
    myCatalogDeletionRequests(brand_id: $brandId) {
      ...MwebCatalogDeletionRequest
    }
  }
  ${DELETION_REQUEST}
`;

export const REQUEST_CATALOG_DELETION: TypedDocumentNode<
  { requestCatalogDeletion: DeletionRequestRow },
  { input: Record<string, unknown> }
> = gql`
  mutation MwebRequestCatalogDeletion($input: RequestCatalogDeletionInput!) {
    requestCatalogDeletion(input: $input) {
      ...MwebCatalogDeletionRequest
    }
  }
  ${DELETION_REQUEST}
`;

export const WITHDRAW_CATALOG_DELETION: TypedDocumentNode<
  { withdrawCatalogDeletion: DeletionRequestRow },
  { id: string }
> = gql`
  mutation MwebWithdrawCatalogDeletion($id: ID!) {
    withdrawCatalogDeletion(id: $id) {
      ...MwebCatalogDeletionRequest
    }
  }
  ${DELETION_REQUEST}
`;

export const CATALOG_DELETION_PREVIEW: TypedDocumentNode<
  { catalogDeletionPreview: DeletionPreview },
  { kind: string; targetId: string }
> = gql`
  query MwebCatalogDeletionPreview($kind: CatalogDeletionKind!, $targetId: ID!) {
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
`;
