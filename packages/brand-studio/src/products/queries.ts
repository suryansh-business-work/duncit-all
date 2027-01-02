import { gql, type TypedDocumentNode } from '@apollo/client';
import type { CommissionGstTerms } from '@duncit/utils';

const PRODUCT_FIELDS = `
  id
  product_name
  description
  image_url
  images
  size_label
  height_cm
  weight_kg
  length_cm
  breadth_cm
  package_type
  hsn_code
  is_fragile
  is_liquid
  shelf_life_days
  tax_percent
  mrp
  color
  inventory_count
  available_count
  low_stock_alert
  notify_low_stock
  return_window_days
  country_of_origin
  importer_details
  warranty_terms
  return_shipping
  unit_cost
  commission_pct
  delivery_target
  pickup_location_id
  free_delivery_above
  super_category_id
  category_id
  sub_category_id
  categories {
    super_category_id
    category_id
    sub_category_id
    super_category_name
    category_name
    sub_category_name
  }
  options {
    name
    values
  }
  variants {
    option_label
    option_values {
      name
      value
    }
    sku
    color
    size_label
    description
    unit_cost
    mrp
    inventory_count
    images
    height_cm
    breadth_cm
    length_cm
    weight_kg
  }
  listing_review_status
  listing_review_notes
  is_duncit_delivery_partner
  status
  is_active
  updated_at
`;

/** Legacy full-list doc — still used by ProductListingEditorPage's fallback fetch. */
export const MY_PRODUCT_LISTINGS = gql`
  query MyProductListings($brand_id: ID) { myProductListings(brand_id: $brand_id) { ${PRODUCT_FIELDS} } }
`;

export const MY_PRODUCT_LISTINGS_TABLE: TypedDocumentNode<
  { myProductListingsTable: { total: number; rows: ProductListingRow[] } },
  { brand_id?: string | null; query?: unknown }
> = gql`
  query MyProductListingsTable($brand_id: ID, $query: TableQueryInput) {
    myProductListingsTable(brand_id: $brand_id, query: $query) {
      total
      rows { ${PRODUCT_FIELDS} }
    }
  }
`;

export const UPDATE_QUANTITY = gql`
  mutation UpdateMyProductListingQuantity($product_doc_id: ID!, $inventory_count: Int!) {
    updateMyProductListingQuantity(product_doc_id: $product_doc_id, inventory_count: $inventory_count) { ${PRODUCT_FIELDS} }
  }
`;

export const DELETE_LISTING = gql`
  mutation DeleteMyProductListing($product_doc_id: ID!) {
    deleteMyProductListing(product_doc_id: $product_doc_id)
  }
`;

/** Temporarily hide/show an own approved listing in the shop (reversible). */
export const SET_LISTING_ACTIVE = gql`
  mutation SetMyProductListingActive($product_doc_id: ID!, $active: Boolean!) {
    setMyProductListingActive(product_doc_id: $product_doc_id, active: $active) { id is_active }
  }
`;

export const MY_PRODUCT_ANALYTICS = gql`
  query MyProductAnalytics($product_doc_id: ID!) {
    myProductAnalytics(product_doc_id: $product_doc_id) {
      total_views
      total_clicks
      orders
      units_sold
      gross_revenue
      total_earning
      currency_symbol
      linked_pods
      locations {
        location
        units_sold
        orders
      }
      variants {
        variant_id
        variant_label
        units_sold
        orders
        views
        clicks
      }
    }
  }
`;

export const UPDATE_PRODUCT_SETTINGS = gql`
  mutation UpdateMyProductSettings($product_doc_id: ID!, $low_stock_alert: Int!, $notify_low_stock: Boolean!, $return_window_days: Int, $country_of_origin: String, $importer_details: String, $warranty_terms: String, $return_shipping: String) {
    updateMyProductSettings(
      product_doc_id: $product_doc_id
      low_stock_alert: $low_stock_alert
      notify_low_stock: $notify_low_stock
      return_window_days: $return_window_days
      country_of_origin: $country_of_origin
      importer_details: $importer_details
      warranty_terms: $warranty_terms
      return_shipping: $return_shipping
    ) {
      ${PRODUCT_FIELDS}
    }
  }
`;

/** Row shape for the "Your listed products" table (myProductListingsTable rows). */
export interface ProductListingRow {
  id: string;
  product_name: string;
  description?: string | null;
  image_url?: string | null;
  images?: string[] | null;
  size_label?: string | null;
  color?: string | null;
  inventory_count?: number | null;
  available_count?: number | null;
  low_stock_alert?: number | null;
  notify_low_stock?: boolean | null;
  unit_cost?: number | null;
  delivery_target?: string | null;
  listing_review_status: string;
  status?: string | null;
  is_active?: boolean | null;
  updated_at?: string | null;
}

/** The GST rates Finance has set, for the listing's GST picker. */
export const PRODUCT_GST_RATES: TypedDocumentNode<{ publicFinanceSettings: { product_gst_rates: number[] } }> = gql`
  query ProductGstRates {
    publicFinanceSettings {
      product_gst_rates
    }
  }
`;

/** Finance's choice for GST on Duncit's commission, shown under the commission field. */
export const COMMISSION_GST_TERMS: TypedDocumentNode<{ commissionGstTerms: CommissionGstTerms }> = gql`
  query CommissionGstTerms {
    commissionGstTerms {
      charged
      on_top
      rate_pct
    }
  }
`;
