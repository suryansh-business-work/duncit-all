export const podShopPolicyTypeDefs = /* GraphQL */ `
  "A brand's own Pod Shop rules. A null field is unset: the product behaves as it did without it."
  type BrandPodShopPolicy {
    "null = each product's own return window; false = no returns; true = return_window_days for every product."
    returns_allowed: Boolean
    return_window_days: Int
    "Flat delivery fee per parcel; null = the courier rate or the product's own charge."
    delivery_fee: Float
    "Goods value per parcel from which delivery is free; null = the product's own threshold."
    free_delivery_min: Float
    "Recorded for Finance. No amount is calculated or moved by it."
    commission_returned_on_refund: Boolean
    customer_care_phone: String!
    customer_care_email: String!
  }

  input BrandPodShopPolicyInput {
    returns_allowed: Boolean
    return_window_days: Int
    delivery_fee: Float
    free_delivery_min: Float
    commission_returned_on_refund: Boolean
    customer_care_phone: String
    customer_care_email: String
  }

  "Who sells a product, as a buyer is shown it. A field nobody has filled in is blank."
  type PodShopSeller {
    business_name: String!
    address: String!
    gstin: String!
    phone: String!
    email: String!
    website: String!
  }

  "Duncit's Grievance Officer, who answers for the Pod Shop marketplace."
  type PodShopGrievanceOfficer {
    name: String!
    designation: String!
    email: String!
    phone: String!
    address: String!
  }

  "What a buyer is told about a Pod Shop product before paying."
  type PodShopTerms {
    returnable: Boolean!
    "Days after delivery; 0 when it cannot be returned."
    return_window_days: Int!
    "Courier-delivered: only then is there a delivery charge."
    ships: Boolean!
    "The brand's flat fee per parcel; null = worked out at checkout from the address."
    delivery_fee: Float
    "Goods value from which delivery is free; null = no such offer."
    free_delivery_above: Float
    country_of_origin: String!
    "Importer's name and address, for a product made outside India."
    importer_details: String!
    "The seller's warranty or guarantee; blank when none is on record."
    warranty_terms: String!
    "Who pays to send it back, and how much; blank when unstated or not returnable."
    return_shipping: String!
    "Null while nothing about the seller is on record."
    seller: PodShopSeller
    "Null until Legal has named one."
    grievance_officer: PodShopGrievanceOfficer
  }

  "One thing a buyer must be shown that is not on record yet."
  type PodShopGap {
    "SELLER_NAME, SELLER_ADDRESS, SELLER_GSTIN, CUSTOMER_CARE, COUNTRY_OF_ORIGIN or GRIEVANCE_OFFICER."
    code: String!
    "Products affected, for COUNTRY_OF_ORIGIN; 1 otherwise."
    count: Int!
  }

  extend type InventoryProduct {
    pod_shop_terms: PodShopTerms!
  }

  extend type PodProductRequest {
    "Null when the product is no longer in the catalogue."
    pod_shop_terms: PodShopTerms
  }

  extend type Query {
    brandPodShopPolicy(brand_doc_id: ID!): BrandPodShopPolicy!
    "What is still missing for one brand's products; without a brand, for Duncit's own products."
    podShopDisclosureGaps(brand_doc_id: ID): [PodShopGap!]!
  }

  extend type Mutation {
    "Replaces the brand's Pod Shop rules. A field left out is cleared."
    saveBrandPodShopPolicy(brand_doc_id: ID!, input: BrandPodShopPolicyInput!): BrandPodShopPolicy!
  }
`;
