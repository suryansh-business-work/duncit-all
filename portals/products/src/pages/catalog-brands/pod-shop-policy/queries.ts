import { gql } from '@apollo/client';

/** A brand's Pod Shop rules, and what buyers are still not shown. */

export interface BrandPodShopPolicy {
  returns_allowed: boolean | null;
  return_window_days: number | null;
  delivery_fee: number | null;
  free_delivery_min: number | null;
  commission_returned_on_refund: boolean | null;
  customer_care_phone: string;
  customer_care_email: string;
}

export interface PodShopGap {
  code: string;
  count: number;
}

const POLICY_FIELDS = `
  returns_allowed
  return_window_days
  delivery_fee
  free_delivery_min
  commission_returned_on_refund
  customer_care_phone
  customer_care_email
`;

export const BRAND_POD_SHOP_POLICY = gql`
  query BrandPodShopPolicy($brandId: ID!) {
    brandPodShopPolicy(brand_doc_id: $brandId) {
      ${POLICY_FIELDS}
    }
  }
`;

export const SAVE_BRAND_POD_SHOP_POLICY = gql`
  mutation SaveBrandPodShopPolicy($brandId: ID!, $input: BrandPodShopPolicyInput!) {
    saveBrandPodShopPolicy(brand_doc_id: $brandId, input: $input) {
      ${POLICY_FIELDS}
    }
  }
`;

export const POD_SHOP_DISCLOSURE_GAPS = gql`
  query PodShopDisclosureGaps($brandId: ID) {
    podShopDisclosureGaps(brand_doc_id: $brandId) {
      code
      count
    }
  }
`;

/** Refetched by anything that can fill a gap. */
export const GAPS_OPERATION_NAME = 'PodShopDisclosureGaps';
