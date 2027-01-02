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
import { PINNED_BAR_ROOM } from '../../components/PinnedBottomBar';
import BrandProductsFrame from './BrandProductsFrame';
import ListingActionsBar from './ListingActionsBar';
import ProductDetailFrame from './ProductDetailFrame';
import ProductListingCards from './ProductListingCards';
import ProductSettingsFrame from './ProductSettingsFrame';

const PAGES = {
  wizard: <BrandWizardRoute />,
  settings: <BrandSettingsPage />,
  products: <ListProductsPage Listings={ProductListingCards} Frame={BrandProductsFrame} />,
  'product-editor': (
    // Room under the page for the pinned Back / Next, which wraps to two rows on the last step.
    <Box sx={{ pb: PINNED_BAR_ROOM, mb: 6 }}>
      <ProductListingEditorPage ActionsFrame={ListingActionsBar} />
    </Box>
  ),
  'product-details': <ProductDetailPage Frame={ProductDetailFrame} />,
  'product-settings': <ProductSettingsPage Frame={ProductSettingsFrame} />,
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
      <Box sx={{ maxWidth: 1080, mx: 'auto', width: '100%' }} data-testid={`brand-studio-${page}`}>
        {PAGES[page]}
      </Box>
    </BrandStudioHost>
  );
}
