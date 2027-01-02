import { Box } from '@mui/material';

import { ProductCard } from '../../../components/product-card';
import { ProductSlider } from '../../../components/ProductSlider';
import { SectionHeading } from '../../../components/SectionHeading';
import { paths } from '../../../lib/paths';
import { useStoreT } from '../../../i18n';
import type { SectionProps } from './types';

/** Up to this many cards are laid out as a grid; more than this scroll. */
const GRID_MAX = 4;

const GRID_SX = {
  listStyle: 'none',
  m: 0,
  p: 0,
  display: 'grid',
  gap: { xs: '10px', md: '20px' },
  gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' },
} as const;

/** Where "Shop all" goes: the collection, else the first category, else the whole shop. */
function sliderTarget(section: SectionProps['section']): string {
  if (section.collection) return paths.collection(section.collection.slug);
  const category = section.categories[0];
  return category ? paths.category(category.slug) : paths.shop;
}

/** PRODUCT_SLIDER: a few cards as a grid, more as a scrolling rail, each with quick add. */
export function ProductSliderSection({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  const { products } = section;
  if (products.length === 0) return null;
  const title = section.title || t('ecommStore.home.featured');
  const heading = { title, subtitle: section.subtitle, viewAll: sliderTarget(section), viewAllLabel: t('ecommStore.home.shopAll') };
  if (products.length > GRID_MAX) return <ProductSlider {...heading} products={products} />;
  return (
    <Box component="section" aria-label={title}>
      <SectionHeading {...heading} />
      <Box component="ul" sx={GRID_SX}>
        {products.map((product) => (
          <Box component="li" key={product.id} sx={{ minWidth: 0 }}>
            <ProductCard product={product} />
          </Box>
        ))}
      </Box>
    </Box>
  );
}
