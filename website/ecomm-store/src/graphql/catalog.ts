import { gql, type TypedDocumentNode } from '@apollo/client';

import { BLOG_CARD_FIELDS, type StoreBlogCard } from './blog';
import { BREED_FIELDS, type StoreBreed } from './breeds';
import { COMBO_FIELDS, type StoreCombo } from './combo-fields';
import type { StorePetType } from './settings';
import type { NoVars } from './types';

/** A size (or flavour) a shopper can pick on the card itself. */
export interface StoreCardOption {
  variant_id: string;
  label: string;
  price: number;
  mrp: number;
  discount_pct: number;
  lowest_price_30d: number | null;
  in_stock: boolean;
}

/** A product as a shelf card: the one selection every rail and grid reads. */
export interface StoreProductCard {
  id: string;
  slug: string;
  title: string;
  brand_id: string | null;
  brand_name: string;
  image_url: string;
  hover_image_url: string;
  price: number;
  /** The printed maximum retail price; 0 when there is none. */
  mrp: number;
  /** Counted from `lowest_price_30d`, never from the MRP. */
  discount_pct: number;
  lowest_price_30d: number | null;
  has_variants: boolean;
  /** The variant the card prices, which its cart button adds; '' when none. */
  lead_variant_id: string;
  in_stock: boolean;
  low_stock: boolean;
  is_bestseller: boolean;
  rating: number;
  rating_count: number;
  offer_text: string;
  short_description: string;
  options: StoreCardOption[];
}

export const CARD_FIELDS = `
  id
  slug
  title
  brand_id
  brand_name
  image_url
  hover_image_url
  price
  mrp
  discount_pct
  lowest_price_30d
  has_variants
  lead_variant_id
  in_stock
  low_stock
  is_bestseller
  rating
  rating_count
  offer_text
  short_description options { variant_id label price mrp discount_pct lowest_price_30d in_stock }
`;

export type StoreSort = 'RELEVANCE' | 'NEWEST' | 'PRICE_ASC' | 'PRICE_DESC' | 'BESTSELLING' | 'DISCOUNT' | 'RATING';

export interface StoreFacetFilter {
  facet: string;
  values: string[];
}

export interface StoreSearchInput {
  q?: string;
  pet_type?: string;
  category?: string;
  collection?: string;
  brand_ids?: string[];
  facets?: StoreFacetFilter[];
  min_price?: number;
  max_price?: number;
  in_stock_only?: boolean;
  on_sale?: boolean;
  /** Only products discounted at least this much (flash-sale tabs). */
  min_discount_pct?: number;
  /** A FLASH_SALE section's id: only products whose own sale price runs with it. */
  flash_sale?: string;
  sort?: StoreSort;
  page?: number;
  page_size?: number;
}

export interface StoreFacetPanel {
  id: string;
  name: string;
  slug: string;
  options: { label: string; slug: string; count: number; selected: boolean }[];
}

export interface StoreCountOption {
  id: string;
  name: string;
  count: number;
  selected: boolean;
  slug?: string;
}

export interface StoreSearchPage {
  items: StoreProductCard[];
  total: number;
  page: number;
  page_size: number;
  sort: StoreSort;
  price_min: number;
  price_max: number;
  /** How many of these are on sale; 0 leaves the filter off the bar. */
  on_sale_count: number;
  brands: StoreCountOption[];
  facets: StoreFacetPanel[];
  pet_types: StoreCountOption[];
}

export const STORE_SEARCH: TypedDocumentNode<{ storeSearch: StoreSearchPage }, { input: StoreSearchInput }> = gql`
  query EcommStoreSearch($input: StoreSearchInput!) {
    storeSearch(input: $input) {
      items { ${CARD_FIELDS} }
      total
      page
      page_size
      sort
      price_min
      price_max
      on_sale_count
      brands { id name count selected }
      facets { id name slug options { label slug count selected } }
      pet_types { id name slug count selected }
    }
  }
`;

export interface StoreSuggest {
  products: StoreProductCard[];
  categories: { id: string; name: string; slug: string }[];
  brands: { id: string; name: string; slug: string; logo_url: string }[];
}

export const STORE_SUGGEST: TypedDocumentNode<{ storeSuggest: StoreSuggest }, { q: string }> = gql`
  query EcommStoreSuggest($q: String!) {
    storeSuggest(q: $q) {
      products { ${CARD_FIELDS} }
      categories { id name slug }
      brands { id name slug logo_url }
    }
  }
`;

export const STORE_PRODUCTS_BY_IDS: TypedDocumentNode<{ storeProductsByIds: StoreProductCard[] }, { ids: string[] }> = gql`
  query EcommStoreProductsByIds($ids: [ID!]!) {
    storeProductsByIds(ids: $ids) { ${CARD_FIELDS} }
  }
`;

export const STORE_RELATED: TypedDocumentNode<{ storeRelatedProducts: StoreProductCard[] }, { product_id: string; limit?: number }> = gql`
  query EcommStoreRelated($product_id: ID!, $limit: Int) {
    storeRelatedProducts(product_id: $product_id, limit: $limit) { ${CARD_FIELDS} }
  }
`;

export const STORE_WISHLIST: TypedDocumentNode<{ storeWishlist: StoreProductCard[] }, { cart_token: string }> = gql`
  query EcommStoreWishlist($cart_token: String) {
    storeWishlist(cart_token: $cart_token) { ${CARD_FIELDS} }
  }
`;

export const STORE_WISHLIST_IDS: TypedDocumentNode<{ storeWishlistIds: string[] }, { cart_token: string }> = gql`
  query EcommStoreWishlistIds($cart_token: String) {
    storeWishlistIds(cart_token: $cart_token)
  }
`;

export const TOGGLE_WISHLIST: TypedDocumentNode<{ storeToggleWishlist: string[] }, { cart_token: string; product_id: string }> = gql`
  mutation EcommStoreToggleWishlist($cart_token: String, $product_id: ID!) {
    storeToggleWishlist(cart_token: $cart_token, product_id: $product_id)
  }
`;

export interface StoreBrandInfo {
  id: string;
  name: string;
  slug: string;
  logo_url: string;
  tagline: string;
}

export const STORE_BRANDS: TypedDocumentNode<{ storeBrands: StoreBrandInfo[] }, NoVars> = gql`
  query EcommStoreBrands {
    storeBrands { id name slug logo_url tagline }
  }
`;

export type StoreHomeSectionKind =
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
  | 'PET_PODS'
  | 'FAQS'
  | 'PRODUCT_TABS'
  | 'TRUST_BAND'
  | 'VIDEO'
  | 'BLOG'
  | 'REVIEWS'
  | 'COMBOS'
  | 'BREEDS'
  | 'PACK_VALUE';

/** The storefront pages whose sections the operator arranges. */
export type StoreSectionPage = 'HOME' | 'DEALS' | 'ABOUT';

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
  /** A VIDEO's film: an mp4 or webm file, or a YouTube address. */
  video_url: string;
  cta_label: string;
  link: string;
}

export interface StoreCategoryTile {
  id: string;
  name: string;
  slug: string;
  image_url: string;
}

export interface StoreHomeSection {
  id: string;
  kind: StoreHomeSectionKind;
  title: string;
  subtitle: string;
  items: StoreSectionItem[];
  collection: { id: string; name: string; slug: string } | null;
  products: StoreProductCard[];
  categories: StoreCategoryTile[];
  pet_types: StorePetType[];
  brands: StoreBrandInfo[];
  /** FLASH_SALE: the discount tabs, e.g. [10, 20, 30, 40]. */
  discount_tiers: number[];
  /** FLASH_SALE: when the countdown ends (ISO); the section hides after it. */
  ends_at: string | null;
  /** PRODUCT_TABS: each tab with its products. */
  tabs: { source: 'NEWEST' | 'BESTSELLING'; products: StoreProductCard[] }[];
  /** BLOG: the latest posts. */
  posts: StoreBlogCard[];
  /** REVIEWS: what shoppers wrote. */
  reviews: StoreHomeReview[];
  /** COMBOS: the live sets. */
  combos: StoreCombo[];
  /** BREEDS: the breeds to tap. */
  breeds: StoreBreed[];
}

/** Where a review of the store came from; SAMPLE is made-up text a test store shows, marked as such. */
export type StoreFeedbackSource = 'STORE' | 'INSTAGRAM' | 'WHATSAPP' | 'GOOGLE' | 'EMAIL' | 'IN_PERSON' | 'SAMPLE';

/** An approved review, as the home page quotes it; no product when it is about the store itself. */
export interface StoreHomeReview {
  id: string;
  rating: number;
  comment: string;
  reviewer: string;
  source: StoreFeedbackSource;
  product_title: string;
  product_slug: string;
  product_image_url: string;
}

/** One arranged section: the selection the home and every other arranged page read. */
const SECTION_FIELDS = `
  id
  kind
  title
  subtitle
  items { id eyebrow title subtitle image_url mobile_image_url dark_image_url dark_mobile_image_url video_url cta_label link }
  collection { id name slug }
  products { ${CARD_FIELDS} }
  categories { id name slug image_url }
  pet_types { id name slug icon_url image_url description }
  brands { id name slug logo_url tagline }
  discount_tiers
  ends_at
  tabs { source products { ${CARD_FIELDS} } }
  posts { ${BLOG_CARD_FIELDS} }
  reviews { id rating comment reviewer source product_title product_slug product_image_url }
  combos { ${COMBO_FIELDS} }
  breeds { ${BREED_FIELDS} }
`;

export const STORE_HOME: TypedDocumentNode<{ storeHome: StoreHomeSection[] }, NoVars> = gql`
  query EcommStoreHome {
    storeHome { ${SECTION_FIELDS} }
  }
`;

export const STORE_PAGE_SECTIONS: TypedDocumentNode<{ storePageSections: StoreHomeSection[] }, { page: StoreSectionPage }> = gql`
  query EcommStorePageSections($page: StoreSectionPage) {
    storePageSections(page: $page) { ${SECTION_FIELDS} }
  }
`;
