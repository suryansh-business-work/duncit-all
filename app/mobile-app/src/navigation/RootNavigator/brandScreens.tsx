import type { ComponentType } from 'react';

import { withProductGate } from '@/navigation/withProductGate';
import { withStudioOptionGate } from '@/navigation/withStudioOptionGate';
import { BrandDeletionRefundsScreen } from '@/screens/BrandDeletionRefundsScreen';
import { BrandDetailsScreen } from '@/screens/BrandDetailsScreen';
import { BrandIntegrationsScreen } from '@/screens/BrandIntegrationsScreen';
import { BrandListScreen } from '@/screens/BrandListScreen';
import { BrandReturnsScreen } from '@/screens/BrandReturnsScreen';
import { Stack } from './stack';

/**
 * A Brand Studio page: product-gated, behind its app flag, and kept to brand
 * partners (ECOMM_MANAGER) like the Partner app's SectionGate on /ecomm-brand.
 */
const brandScreen = <P extends object>(Screen: ComponentType<P>, flag: string) =>
  withProductGate(
    withStudioOptionGate(Screen, { flag, role: 'ECOMM_MANAGER', options: 'BrandOptions' }),
  );

// Built at module scope (S6478) — a wrapper made during render would remount the screen.
const GatedBrandList = brandScreen(BrandListScreen, 'app_studio_brand_brands');
const GatedBrandDetails = brandScreen(BrandDetailsScreen, 'app_studio_brand_brands');
const GatedBrandIntegrations = brandScreen(
  BrandIntegrationsScreen,
  'app_studio_brand_integrations',
);
const GatedBrandReturns = brandScreen(BrandReturnsScreen, 'app_studio_brand_returns');
const GatedBrandDeletionRefunds = brandScreen(
  BrandDeletionRefundsScreen,
  'app_studio_brand_deletion_refunds',
);

/** Brand Studio → Your Brands (and one brand), Integrations, Product Returns and Deletion Refunds. */
export function renderBrandScreens() {
  return (
    <>
      <Stack.Screen name="BrandList" component={GatedBrandList} />
      <Stack.Screen name="BrandDetails" component={GatedBrandDetails} />
      <Stack.Screen name="BrandIntegrations" component={GatedBrandIntegrations} />
      <Stack.Screen name="BrandReturns" component={GatedBrandReturns} />
      <Stack.Screen name="BrandDeletionRefunds" component={GatedBrandDeletionRefunds} />
    </>
  );
}
