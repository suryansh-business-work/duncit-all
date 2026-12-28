import type { ReactElement } from 'react';
import { Box } from '@mui/material';
import {
  BrandSettingsPage,
  BrandStudioHost,
  BrandWizardRoute,
  ListProductsPage,
  ProductDetailPage,
  ProductListingEditorPage,
  ProductSettingsPage,
} from '@duncit/brand-studio';
import { urlConfigs } from '../../config/url-configs';
import ProductListingCards from './ProductListingCards';

const PAGES = {
  wizard: <BrandWizardRoute />,
  settings: <BrandSettingsPage />,
  products: <ListProductsPage Listings={ProductListingCards} />,
  'product-editor': <ProductListingEditorPage />,
  'product-details': <ProductDetailPage />,
  'product-settings': <ProductSettingsPage />,
} satisfies Record<string, ReactElement>;

export type BrandStudioPageKey = keyof typeof PAGES;

/**
 * Setting a brand up, its settings and its products (/ecomm-brand/...): the
 * Partner app's own pages at the Partner app's own paths, so a link inside them
 * works in both. Native twins: BrandWizardScreen, BrandWarehousesScreen and the
 * brand product screens.
 */
export default function BrandStudioPage({ page }: Readonly<{ page: BrandStudioPageKey }>) {
  return (
    <BrandStudioHost apiOrigin={urlConfigs.apiBaseUrl}>
      <Box sx={{ p: 2, maxWidth: 1080, mx: 'auto', width: '100%' }} data-testid={`brand-studio-${page}`}>
        {PAGES[page]}
      </Box>
    </BrandStudioHost>
  );
}
