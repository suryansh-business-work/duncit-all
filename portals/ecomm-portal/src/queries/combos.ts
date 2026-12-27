import { gql, type TypedDocumentNode } from '@apollo/client';
import type { StoreCartLine, StoreCombo as Combo } from '@duncit/gql-types';

export type ComboItem = Pick<StoreCartLine, 'product_id' | 'variant_id' | 'name' | 'variant_label' | 'image_url' | 'unit_price' | 'quantity'>;
/** Products sold together for less, priced by the server from what they cost today. */
export type StoreCombo = Omit<Combo, '__typename' | 'items'> & { items: ComboItem[] };

const COMBO_FIELDS = `
  id name slug description image_url offer_type offer_value allow_coupon
  items { product_id variant_id name variant_label image_url unit_price quantity }
  items_total price saving available starts_at ends_at is_active sort_order
`;

export const STORE_COMBOS: TypedDocumentNode<{ storeAdminCombos: StoreCombo[] }> = gql`
  query StoreAdminCombos {
    storeAdminCombos { ${COMBO_FIELDS} }
  }
`;

export const SAVE_COMBO = gql`
  mutation StoreSaveCombo($id: ID, $input: StoreComboInput!) {
    storeSaveCombo(id: $id, input: $input) { ${COMBO_FIELDS} }
  }
`;

export const DELETE_COMBO = gql`
  mutation StoreDeleteCombo($id: ID!) {
    storeDeleteCombo(id: $id)
  }
`;

export const REORDER_COMBOS = gql`
  mutation StoreReorderCombos($ids: [ID!]!) {
    storeReorderCombos(ids: $ids)
  }
`;

export interface ComboProduct {
  id: string;
  product_name: string;
  title: string;
  image_url: string;
  price: number;
  variant_option: string;
  variants: { id: string; option_label: string; price: number }[];
}

/** What a combo's row needs of a product: its price, and its sizes when it has any. */
export const COMBO_PRODUCT: TypedDocumentNode<{ storeAdminProduct: ComboProduct }, { id: string }> = gql`
  query StoreComboProduct($id: ID!) {
    storeAdminProduct(id: $id) {
      id
      product_name
      title
      image_url
      price
      variant_option
      variants { id option_label price }
    }
  }
`;
