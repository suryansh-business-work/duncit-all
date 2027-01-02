import { gql, type TypedDocumentNode } from '@apollo/client';

export type SectionKind =
  | 'HERO_SLIDER'
  | 'PET_TYPES'
  | 'CATEGORY_GRID'
  | 'COLLECTION_CAROUSEL'
  | 'PROMO_BANNERS'
  | 'BRANDS'
  | 'USP_STRIP'
  | 'NEWSLETTER'
  | 'FLASH_SALE'
  | 'PRODUCT_SLIDER'
  | 'CATEGORY_ICONS'
  | 'RANGE_SHOWCASE'
  | 'EARN_PROMO'
  | 'FREE_DELIVERY'
  | 'PAGE_INTRO'
  | 'PRODUCT_FEATURE'
  | 'PACK_VALUE'
  | 'PET_PODS'
  | 'FAQS'
  | 'PRODUCT_TABS'
  | 'TRUST_BAND'
  | 'VIDEO'
  | 'BLOG'
  | 'REVIEWS'
  | 'COMBOS'
  | 'BREEDS';

/** The storefront page a section belongs to. */
export type SectionPage = 'HOME' | 'DEALS' | 'ABOUT';

/** Where a product slider takes its products from. */
export type ProductSource = 'MANUAL' | 'COLLECTION' | 'CATEGORY' | 'BESTSELLING' | 'NEWEST' | 'DISCOUNT' | 'FEATURED';

export interface StoreSectionItem {
  id: string;
  /** The small line above a title, or the badge on a tile. */
  eyebrow: string;
  title: string;
  subtitle: string;
  image_url: string;
  mobile_image_url: string;
  /** The pictures for the dark look; blank keeps the ones above. */
  dark_image_url: string;
  dark_mobile_image_url: string;
  /** A video section's film. */
  video_url: string;
  cta_label: string;
  link: string;
}

export interface StoreSection {
  id: string;
  page: SectionPage;
  kind: SectionKind;
  title: string;
  subtitle: string;
  items: StoreSectionItem[];
  collection_id: string | null;
  category_ids: string[];
  product_limit: number;
  /** A flash sale's discount steps, in percent. */
  discount_tiers: number[];
  product_source: ProductSource;
  /** A MANUAL slider's picks, in order, or the one product a spotlight shows. */
  product_ids: string[];
  sort_order: number;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
}

const SECTION_FIELDS = `
  id
  page
  kind
  title
  subtitle
  items {
    id
    eyebrow
    title
    subtitle
    image_url
    mobile_image_url
    dark_image_url
    dark_mobile_image_url
    video_url
    cta_label
    link
  }
  collection_id
  category_ids
  product_limit
  discount_tiers
  product_source
  product_ids
  sort_order
  is_active
  starts_at
  ends_at
`;

/** One storefront page's sections, in the order the page draws them. */
export const STORE_SECTIONS: TypedDocumentNode<{ storeAdminSections: StoreSection[] }, { page: SectionPage }> = gql`
  query StoreAdminSections($page: StoreSectionPage) {
    storeAdminSections(page: $page) {
      ${SECTION_FIELDS}
    }
  }
`;

export const SAVE_SECTION = gql`
  mutation StoreSaveSection($id: ID, $input: StoreSectionInput!) {
    storeSaveSection(id: $id, input: $input) {
      ${SECTION_FIELDS}
    }
  }
`;

export const DELETE_SECTION = gql`
  mutation StoreDeleteSection($id: ID!) {
    storeDeleteSection(id: $id)
  }
`;

export const REORDER_SECTIONS = gql`
  mutation StoreReorderSections($ids: [ID!]!) {
    storeReorderSections(ids: $ids)
  }
`;

export type StoreLinkTargetGroup = 'PET_TYPE' | 'CATEGORY' | 'COLLECTION' | 'BRAND' | 'PAGE' | 'BLOG';

/** A live storefront page a tile or banner can link to: its name and its same-site path. */
export interface StoreLinkTarget {
  group: StoreLinkTargetGroup;
  label: string;
  path: string;
}

export const STORE_LINK_TARGETS: TypedDocumentNode<{ storeAdminLinkTargets: StoreLinkTarget[] }> = gql`
  query StoreAdminLinkTargets {
    storeAdminLinkTargets {
      group
      label
      path
    }
  }
`;
