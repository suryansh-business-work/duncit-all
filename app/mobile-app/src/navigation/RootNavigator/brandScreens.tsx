import type { ComponentType } from 'react';

import { withProductGate } from '@/navigation/withProductGate';
import { withStudioOptionGate } from '@/navigation/withStudioOptionGate';
import { BrandDeletionRefundsScreen } from '@/screens/BrandDeletionRefundsScreen';
import { BrandDetailsScreen } from '@/screens/BrandDetailsScreen';
import { BrandIntegrationsScreen } from '@/screens/BrandIntegrationsScreen';
import { BrandListScreen } from '@/screens/BrandListScreen';
import { BrandProductDetailScreen } from '@/screens/BrandProductDetailScreen';
import { BrandProductEditorScreen } from '@/screens/BrandProductEditorScreen';
import { BrandProductSettingsScreen } from '@/screens/BrandProductSettingsScreen';
import { BrandProductsScreen } from '@/screens/BrandProductsScreen';
import { BrandReturnsScreen } from '@/screens/BrandReturnsScreen';
import { BrandWizardScreen } from '@/screens/BrandWizardScreen';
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
const GatedBrandWizard = brandScreen(BrandWizardScreen, 'app_studio_brand_brands');
const GatedBrandProducts = brandScreen(BrandProductsScreen, 'app_studio_brand_brands');
const GatedBrandProductDetail = brandScreen(BrandProductDetailScreen, 'app_studio_brand_brands');
const GatedBrandProductSettings = brandScreen(
  BrandProductSettingsScreen,
  'app_studio_brand_brands',
);
const GatedBrandProductEditor = brandScreen(BrandProductEditorScreen, 'app_studio_brand_brands');
const GatedBrandIntegrations = brandScreen(
  BrandIntegrationsScreen,
  'app_studio_brand_integrations',
);
const GatedBrandReturns = brandScreen(BrandReturnsScreen, 'app_studio_brand_returns');
const GatedBrandDeletionRefunds = brandScreen(
  BrandDeletionRefundsScreen,
  'app_studio_brand_deletion_refunds',
);

/** Brand Studio → Your Brands (one brand, its setup and its products), Integrations, Product Returns and Deletion Refunds. */
export function renderBrandScreens() {
  return (
    <>
      <Stack.Screen name="BrandList" component={GatedBrandList} />
      <Stack.Screen name="BrandDetails" component={GatedBrandDetails} />
      <Stack.Screen name="BrandWizard" component={GatedBrandWizard} />
      <Stack.Screen name="BrandProducts" component={GatedBrandProducts} />
      <Stack.Screen name="BrandProductDetail" component={GatedBrandProductDetail} />
      <Stack.Screen name="BrandProductSettings" component={GatedBrandProductSettings} />
      <Stack.Screen name="BrandProductEditor" component={GatedBrandProductEditor} />
      <Stack.Screen name="BrandIntegrations" component={GatedBrandIntegrations} />
      <Stack.Screen name="BrandReturns" component={GatedBrandReturns} />
      <Stack.Screen name="BrandDeletionRefunds" component={GatedBrandDeletionRefunds} />
    </>
  );
}
