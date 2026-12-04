import { gql } from '@/generated/graphql';

/**
 * Brand Studio → Your Brands: the partner's own e-commerce brands, one brand's
 * details, pausing and deleting. Server-scoped to the signed-in partner. RN
 * twin of the Partner app's ecomm-brand-page/queries (Partner Brand — never the
 * ecomm.duncit.com store).
 */

export const BrandListRowFragment = gql(`
  fragment MobileBrandListRow on EcommBrand {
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
`);

export const MyBrandsTableDocument = gql(`
  query MobileMyEcommBrandsTable($query: TableQueryInput) {
    myEcommBrandsTable(query: $query) {
      total
      page_size
      rows {
        ...MobileBrandListRow
      }
    }
  }
`);

/** One own brand at any status — the details screen. */
export const MyBrandDetailsDocument = gql(`
  query MobileMyEcommBrand($id: ID!) {
    myEcommBrand(brand_doc_id: $id) {
      ...MobileBrandListRow
      contact_email
      reviewer_notes
      submitted_at
      approved_at
      live_since
      integrations {
        razorpay {
          identifier
        }
      }
    }
  }
`);

/** Temporarily hide/show an own brand (and all its products) in the shop. */
export const SetMyBrandActiveDocument = gql(`
  mutation MobileSetMyEcommBrandActive($id: ID!, $active: Boolean!) {
    setMyEcommBrandActive(brand_doc_id: $id, active: $active) {
      id
      is_active
    }
  }
`);

/** A brand still in setup is deleted outright; a live one goes through a deletion request. */
export const DeleteMyBrandDocument = gql(`
  mutation MobileDeleteMyEcommBrand($id: ID!) {
    deleteMyEcommBrand(brand_doc_id: $id)
  }
`);
