import { useState } from 'react';

import type { StoreCardOption, StoreProductCard } from '../../graphql/catalog';

/** The card's product as the picked size: that one's price and stock, and what its cart button adds. */
export function sizedProduct(product: StoreProductCard, option: StoreCardOption | undefined): StoreProductCard {
  if (!option) return product;
  const { variant_id, price, mrp, discount_pct, lowest_price_30d, in_stock } = option;
  return { ...product, lead_variant_id: variant_id, price, mrp, discount_pct, lowest_price_30d, in_stock, has_variants: false };
}

/** A card's size: the one it prices, until the shopper picks another. A product with a single size has nothing to pick. */
export function useCardSize(product: StoreProductCard) {
  const [picked, setPicked] = useState('');
  const options = product.options.length > 1 ? product.options : [];
  const chosen = options.find((option) => option.variant_id === (picked || product.lead_variant_id));
  return { options, chosen, pick: setPicked, sized: sizedProduct(product, chosen) };
}
