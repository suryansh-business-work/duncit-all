import { gql, type TypedDocumentNode } from '@apollo/client';

import type { NoVars } from './types';

export interface StoreSocialLink {
  label: string;
  url: string;
}

/** A payment method the footer shows as accepted, with the mark the operator uploaded. */
export interface StorePaymentBadge {
  label: string;
  image_url: string;
}

/** The festive looks the store ships (server enum StoreOccasionTheme); NONE keeps the house look. */
export type StoreOccasionTheme =
  | 'NONE'
  | 'DIWALI'
  | 'HOLI'
  | 'DUSSEHRA'
  | 'NAVRATRI'
  | 'DURGA_PUJA'
  | 'GANESH_CHATURTHI'
  | 'JANMASHTAMI'
  | 'MAKAR_SANKRANTI'
  | 'LOHRI'
  | 'PONGAL'
  | 'ONAM'
  | 'RAKSHA_BANDHAN'
  | 'KARWA_CHAUTH'
  | 'BAISAKHI'
  | 'GURU_NANAK_JAYANTI'
  | 'EID'
  | 'CHRISTMAS'
  | 'HALLOWEEN'
  | 'NEW_YEAR'
  | 'VALENTINES_DAY'
  | 'EASTER'
  | 'FRIENDSHIP_DAY'
  | 'MOTHERS_DAY'
  | 'FATHERS_DAY'
  | 'APRIL_FOOLS'
  | 'INDEPENDENCE_DAY'
  | 'REPUBLIC_DAY'
  | 'GANDHI_JAYANTI'
  | 'CHILDRENS_DAY'
  | 'WOMENS_DAY'
  | 'YOGA_DAY'
  | 'EARTH_DAY'
  | 'CHHATH_PUJA';

/** The festive window open right now: the look the store swaps to while it lasts. */
export interface StoreActiveOccasion {
  slug: string;
  label: string;
  theme: StoreOccasionTheme;
  /** Off: the theme's colours only, no animation. */
  effects_enabled: boolean;
  /** A short festive line over the home page's first banner; '' shows none. */
  greeting: string;
  logo_url: string;
  favicon_url: string;
  background_url: string;
  background_color: string;
  announcement_text: string;
  ends_at: string;
}

/** A header or footer link the operator set: a same-site path or an https URL. */
export interface StoreNavLink {
  label: string;
  link: string;
}

/** A policy the buyer agrees to at checkout; title is blank for the built-in ones. */
export interface StoreCheckoutPolicy {
  slug: string;
  title: string;
}

export interface StoreSettings {
  store_enabled: boolean;
  store_name: string;
  tagline: string;
  logo_url: string;
  favicon_url: string;
  support_email: string;
  support_phone: string;
  whatsapp_number: string;
  announcement_enabled: boolean;
  announcement_text: string;
  announcement_link: string;
  guest_checkout_enabled: boolean;
  cod_enabled: boolean;
  cod_fee: number;
  cod_requires_otp: boolean;
  prepaid_discount_pct: number;
  min_order_value: number;
  free_shipping_above: number;
  /** What delivery starts from before the courier has priced it. */
  flat_shipping_fee: number;
  /** Names the wording of `checkout_policies` as it reads now. */
  terms_hash: string;
  checkout_policies: StoreCheckoutPolicy[];
  max_qty_per_line: number;
  returns_enabled: boolean;
  return_window_days: number;
  return_reasons: string[];
  cancel_reasons: string[];
  seo_title: string;
  seo_description: string;
  shipping_policy_html: string;
  returns_policy_html: string;
  terms_html: string;
  about_html: string;
  social_links: StoreSocialLink[];
  payment_badges: StorePaymentBadge[];
  /** The phone home page's greeting line; '' shows the built-in one. */
  home_greeting: string;
  /** The desktop header's links after Shop by pet; empty lists the menu aisles, Deals and Brands. */
  nav_links: StoreNavLink[];
  /** Extra links at the end of the footer's About column. */
  footer_links: StoreNavLink[];
  currency_symbol: string;
  autoship_enabled: boolean;
  autoship_discount_pct: number;
  /** Delivery intervals a subscription may choose, in weeks. */
  autoship_frequencies: number[];
  /** How many days before each automatic order the buyer is emailed. */
  autoship_reminder_days: number;
  /** On: delivery is limited to the operator's pincode list (storePincodeServiceable says which). */
  serviceable_pincodes_enabled: boolean;
  /** On: no payment gateway is configured, so checkout confirms without taking money. */
  dummy_mode: boolean;
  active_occasion: StoreActiveOccasion | null;
}

export const STORE_SETTINGS: TypedDocumentNode<{ storeSettings: StoreSettings }, NoVars> = gql`
  query EcommStoreSettings {
    storeSettings {
      store_enabled
      store_name
      tagline
      logo_url
      favicon_url
      support_email
      support_phone
      whatsapp_number
      announcement_enabled
      announcement_text
      announcement_link
      guest_checkout_enabled
      cod_enabled
      cod_fee
      cod_requires_otp
      prepaid_discount_pct
      min_order_value
      free_shipping_above
      flat_shipping_fee
      terms_hash
      checkout_policies {
        slug
        title
      }
      max_qty_per_line
      returns_enabled
      return_window_days
      return_reasons
      cancel_reasons
      seo_title
      seo_description
      shipping_policy_html
      returns_policy_html
      terms_html
      about_html
      social_links {
        label
        url
      }
      payment_badges {
        label
        image_url
      }
      home_greeting
      nav_links {
        label
        link
      }
      footer_links {
        label
        link
      }
      currency_symbol
      autoship_enabled
      autoship_discount_pct
      autoship_frequencies
      autoship_reminder_days
      serviceable_pincodes_enabled
      dummy_mode
      active_occasion {
        slug
        label
        theme
        effects_enabled
        greeting
        logo_url
        favicon_url
        background_url
        background_color
        announcement_text
        ends_at
      }
    }
  }
`;

export interface StorePetType {
  id: string;
  name: string;
  slug: string;
  icon_url: string;
  image_url: string;
  description: string;
}

export interface StoreCategoryNode {
  id: string;
  name: string;
  slug: string;
  image_url: string;
  pet_type_ids: string[];
  show_in_menu: boolean;
  /** Selected two levels deep; the deepest level carries none. */
  children?: StoreCategoryNode[];
}

export interface StoreCollectionLink {
  id: string;
  name: string;
  slug: string;
  image_url: string;
}

/** One of the store's own pages, as the footer and menu link it. */
export interface StorePageLink {
  id: string;
  title: string;
  slug: string;
}

/** What a pet's menu offers beside its aisles: filters that lead somewhere, and breeds by their photo. */
export interface StorePetMenu {
  pet_type_id: string;
  groups: { name: string; facet: string; options: { label: string; slug: string }[] }[];
  /** The filter the breeds belong to. */
  breed_facet: string;
  breeds: { id: string; name: string; slug: string; image_url: string }[];
}

export interface StoreNavigation {
  pet_types: StorePetType[];
  pet_menus: StorePetMenu[];
  categories: StoreCategoryNode[];
  collections: StoreCollectionLink[];
  pages: StorePageLink[];
}

export const STORE_NAVIGATION: TypedDocumentNode<{ storeNavigation: StoreNavigation }, NoVars> = gql`
  query EcommStoreNavigation {
    storeNavigation {
      pet_types {
        id
        name
        slug
        icon_url
        image_url
        description
      }
      pet_menus {
        pet_type_id
        groups { name facet options { label slug } }
        breed_facet
        breeds { id name slug image_url }
      }
      categories {
        id
        name
        slug
        image_url
        pet_type_ids
        show_in_menu
        children {
          id
          name
          slug
          image_url
          pet_type_ids
          show_in_menu
          children {
            id
            name
            slug
            image_url
            pet_type_ids
            show_in_menu
          }
        }
      }
      collections {
        id
        name
        slug
        image_url
      }
      pages {
        id
        title
        slug
      }
    }
  }
`;

export interface StorePage {
  id: string;
  title: string;
  slug: string;
  content_html: string;
  seo_title: string;
  seo_description: string;
  updated_at: string;
}

export const STORE_PAGE: TypedDocumentNode<{ storePage: StorePage | null }, { slug: string }> = gql`
  query EcommStorePage($slug: String!) {
    storePage(slug: $slug) {
      id
      title
      slug
      content_html
      seo_title
      seo_description
      updated_at
    }
  }
`;

/** Whether the store delivers to a pincode by the operator's list alone; the courier is asked at checkout. */
export interface StorePincodeCheck {
  pincode: string;
  serviceable: boolean;
  /** False when the store serves every pincode the courier can reach. */
  restricted: boolean;
}

export const STORE_PINCODE_SERVICEABLE: TypedDocumentNode<{ storePincodeServiceable: StorePincodeCheck }, { pincode: string }> = gql`
  query EcommStorePincodeServiceable($pincode: String!) {
    storePincodeServiceable(pincode: $pincode) {
      pincode
      serviceable
      restricted
    }
  }
`;

export const PUBLIC_CLIENT_CONFIG: TypedDocumentNode<{ publicClientConfig: { google_maps_api_key: string } }, NoVars> = gql`
  query EcommStorePublicClientConfig {
    publicClientConfig {
      google_maps_api_key
    }
  }
`;

/**
 * The Google sign-in client id, from Tech → Environment → Google OAuth through
 * the server — never baked into the build, so rotating it needs no rebuild.
 */
export const GOOGLE_SIGN_IN_CONFIG: TypedDocumentNode<{ publicClientConfig: { google_client_id: string } }, NoVars> = gql`
  query EcommStoreGoogleSignInConfig {
    publicClientConfig {
      google_client_id
    }
  }
`;
