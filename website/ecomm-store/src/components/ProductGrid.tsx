import type { ReactNode } from 'react';
import { Box } from '@mui/material';

import type { StoreProductCard } from '../graphql/catalog';
import { ProductCard } from './product-card';

/** The cards alone, for a grid built from more than one page of results. */
export function ProductGridItems({ products }: Readonly<{ products: StoreProductCard[] }>) {
  return products.map((product) => (
    <li key={product.id}>
      <ProductCard product={product} />
    </li>
  ));
}

/** The shelf grid: two cards on a phone, three on a tablet, four on a desktop. */
export function ProductGridList({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Box
      component="ul"
      sx={{
        listStyle: 'none',
        p: 0,
        m: 0,
        display: 'grid',
        columnGap: { xs: '14px', md: '24px' },
        rowGap: { xs: '32px', md: '48px' },
        gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' },
      }}
    >
      {children}
    </Box>
  );
}

/** One list of products as a shelf grid. */
export function ProductGrid({ products }: Readonly<{ products: StoreProductCard[] }>) {
  return (
    <ProductGridList>
      <ProductGridItems products={products} />
    </ProductGridList>
  );
}
