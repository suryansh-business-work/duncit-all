import type { ReactNode } from 'react';

import type { StoreProductCard } from '../graphql/catalog';
import { ProductCard } from './product-card';
import { Rail } from './rail';

interface ProductSliderProps {
  title: string;
  subtitle?: string;
  /** "View all" target; omitted hides the link. */
  viewAll?: string;
  viewAllLabel?: string;
  tabs?: ReactNode;
  products: StoreProductCard[];
}

/** A titled rail of product cards. */
export function ProductSlider({ products, ...rail }: Readonly<ProductSliderProps>) {
  return <Rail {...rail} cardWidth={{ xs: 174, md: 305 }} gap={{ xs: '10px', md: '20px' }} items={products.map((product) => ({ key: product.id, node: <ProductCard product={product} /> }))} />;
}
