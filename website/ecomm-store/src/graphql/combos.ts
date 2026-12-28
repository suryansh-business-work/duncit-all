import { gql, type TypedDocumentNode } from '@apollo/client';

import { CARD_FIELDS, type StoreProductCard } from './catalog';
import { CART_FIELDS, type StoreCart } from './cart';
import { COMBO_FIELDS, type StoreCombo } from './combo-fields';
import type { NoVars } from './types';

export const STORE_COMBOS: TypedDocumentNode<{ storeCombos: StoreCombo[] }, NoVars> = gql`
  query EcommStoreCombos {
    storeCombos { ${COMBO_FIELDS} }
  }
`;

export const STORE_COMBO: TypedDocumentNode<{ storeCombo: StoreCombo | null; storeCombos: StoreCombo[] }, { slug: string }> = gql`
  query EcommStoreCombo($slug: String!) {
    storeCombo(slug: $slug) { ${COMBO_FIELDS} }
    storeCombos { ${COMBO_FIELDS} }
  }
`;

export const REMOVE_COMBO: TypedDocumentNode<{ storeRemoveComboFromCart: StoreCart }, { cart_token: string; combo_id: string }> = gql`
  mutation EcommStoreRemoveCombo($cart_token: String, $combo_id: ID!) {
    storeRemoveComboFromCart(cart_token: $cart_token, combo_id: $combo_id) { ${CART_FIELDS} }
  }
`;

export const ADD_COMBO: TypedDocumentNode<{ storeAddComboToCart: StoreCart }, { cart_token: string; combo_id: string }> = gql`
  mutation EcommStoreAddCombo($cart_token: String, $combo_id: ID!) {
    storeAddComboToCart(cart_token: $cart_token, combo_id: $combo_id) { ${CART_FIELDS} }
  }
`;

/** A code the store shows to everyone. */
export interface StorePublicCoupon {
  code: string;
  description: string;
  discount_pct: number;
  min_order_amount: number;
  new_customers_only: boolean;
  valid_until: string | null;
  for_all_products: boolean;
  products: { id: string; slug: string; title: string }[];
}

export const STORE_COUPONS: TypedDocumentNode<{ storeCoupons: StorePublicCoupon[] }, NoVars> = gql`
  query EcommStoreCoupons {
    storeCoupons {
      code
      description
      discount_pct
      min_order_amount
      new_customers_only
      valid_until
      for_all_products
      products { id slug title }
    }
  }
`;

export const PRODUCT_PAIRS: TypedDocumentNode<{ storeProductPairs: StoreProductCard[] }, { product_id: string }> = gql`
  query EcommStoreProductPairs($product_id: ID!) {
    storeProductPairs(product_id: $product_id) { ${CARD_FIELDS} }
  }
`;

export const CART_SUGGESTIONS: TypedDocumentNode<{ storeCartSuggestions: StoreProductCard[] }, { cart_token: string }> = gql`
  query EcommStoreCartSuggestions($cart_token: String) {
    storeCartSuggestions(cart_token: $cart_token) { ${CARD_FIELDS} }
  }
`;
