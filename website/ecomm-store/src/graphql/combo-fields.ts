/** One product of a set, at today's price. */
export interface StoreComboItem {
  product_id: string;
  variant_id: string;
  variant_label: string;
  name: string;
  slug: string;
  image_url: string;
  quantity: number;
  unit_price: number;
}

/** Products sold together for less. The saving comes off any cart holding the full set. */
export interface StoreCombo {
  id: string;
  name: string;
  slug: string;
  description: string;
  image_url: string;
  items: StoreComboItem[];
  /** What the set costs one by one, together, and the difference. */
  items_total: number;
  price: number;
  saving: number;
  available: boolean;
}

export const COMBO_FIELDS = `
  id
  name
  slug
  description
  image_url
  items { product_id variant_id variant_label name slug image_url quantity unit_price }
  items_total
  price
  saving
  available
`;
