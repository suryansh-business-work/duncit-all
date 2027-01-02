import { gql } from '@/generated/graphql';

/**
 * Brand Studio → a brand's products: the listings, everything a partner can do
 * to one, its analytics and reviews, and asking for an ad. RN twin of
 * `products/queries.ts` in `@duncit/brand-studio`.
 */

export const BrandProductFieldsFragment = gql(`
  fragment MobileBrandProduct on InventoryProduct {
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
    status
    is_active
    updated_at
  }
`);

export const BrandProductsTableDocument = gql(`
  query MobileBrandProductsTable($brandId: ID, $query: TableQueryInput) {
    myProductListingsTable(brand_id: $brandId, query: $query) {
      total
      page_size
      rows {
        ...MobileBrandProduct
      }
    }
  }
`);

export const BrandProductsDocument = gql(`
  query MobileBrandProducts($brandId: ID) {
    myProductListings(brand_id: $brandId) {
      ...MobileBrandProduct
    }
  }
`);

export const UpdateProductQuantityDocument = gql(`
  mutation MobileUpdateProductQuantity($id: ID!, $quantity: Int!) {
    updateMyProductListingQuantity(product_doc_id: $id, inventory_count: $quantity) {
      ...MobileBrandProduct
    }
  }
`);

export const SetProductActiveDocument = gql(`
  mutation MobileSetProductActive($id: ID!, $active: Boolean!) {
    setMyProductListingActive(product_doc_id: $id, active: $active) {
      id
      is_active
    }
  }
`);

export const DeleteProductListingDocument = gql(`
  mutation MobileDeleteProductListing($id: ID!) {
    deleteMyProductListing(product_doc_id: $id)
  }
`);

export const SubmitProductListingDocument = gql(`
  mutation MobileSubmitProductListing($input: ProductListingInput!) {
    submitProductListing(input: $input) {
      id
    }
  }
`);

export const UpdateProductListingDocument = gql(`
  mutation MobileUpdateProductListing($id: ID!, $input: ProductListingInput!) {
    updateMyProductListing(product_doc_id: $id, input: $input) {
      id
    }
  }
`);

export const ModerateProductContentDocument = gql(`
  mutation MobileModerateProductContent($input: ModerateProductContentInput!) {
    moderateProductContent(input: $input) {
      allowed
      violations {
        field
        type
        message
      }
    }
  }
`);

export const UpdateProductSettingsDocument = gql(`
  mutation MobileUpdateProductSettings(
    $id: ID!
    $low_stock_alert: Int!
    $notify_low_stock: Boolean!
    $return_window_days: Int
    $country_of_origin: String
    $importer_details: String
    $warranty_terms: String
    $return_shipping: String
  ) {
    updateMyProductSettings(
      product_doc_id: $id
      low_stock_alert: $low_stock_alert
      notify_low_stock: $notify_low_stock
      return_window_days: $return_window_days
      country_of_origin: $country_of_origin
      importer_details: $importer_details
      warranty_terms: $warranty_terms
      return_shipping: $return_shipping
    ) {
      id
    }
  }
`);

export const BrandProductAnalyticsDocument = gql(`
  query MobileBrandProductAnalytics($id: ID!) {
    myProductAnalytics(product_doc_id: $id) {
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
`);

export const BrandProductReviewsDocument = gql(`
  query MobileBrandProductReviews($id: ID!) {
    productReviewSummary(product_id: $id) {
      average_rating
      total
    }
    productReviews(product_id: $id) {
      id
      user_name
      rating
      comment
      images
      up_votes
      down_votes
      seller_reply
    }
  }
`);

export const ReplyToProductReviewDocument = gql(`
  mutation MobileReplyToProductReview($id: ID!, $reply: String!) {
    replyToProductReview(review_id: $id, reply: $reply) {
      id
      seller_reply
    }
  }
`);

export const AdPricingDocument = gql(`
  query MobileAdPricing {
    adPricing {
      auto_per_day
      home_bottom_per_day
      sidebar_per_day
      explore_scroll_per_day
      status_per_day
      venue_list_per_day
      club_list_per_day
      pod_list_per_day
      pod_details_per_day
      currency_symbol
      min_days
      max_days
    }
  }
`);

export const SubmitAdRequestDocument = gql(`
  mutation MobileSubmitAdRequest($input: SubmitAdRequestInput!) {
    submitAdRequest(input: $input) {
      id
      trace_id
    }
  }
`);

export const MobileProductGstRatesDocument = gql(`
  query MobileProductGstRates {
    publicFinanceSettings {
      product_gst_rates
    }
  }
`);

export const MobileCommissionGstTermsDocument = gql(`
  query MobileCommissionGstTerms {
    commissionGstTerms {
      charged
      on_top
      rate_pct
    }
  }
`);
