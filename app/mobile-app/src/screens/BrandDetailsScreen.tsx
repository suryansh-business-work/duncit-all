import { useState } from 'react';
import { Image } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, XStack, YStack } from 'tamagui';

import { radii, spacing } from '@duncit/auth-tokens';
import { BrandAnalytics } from '@/components/brand-list/BrandAnalytics';
import { BrandStatusChips } from '@/components/brand-list/BrandChips';
import { BrandLogs } from '@/components/brand-list/BrandLogs';
import { BrandOverview } from '@/components/brand-list/BrandOverview';
import { openBrandPage, type BrandPage } from '@/components/brand-list/brand-pages';
import { DeskBody } from '@/components/brand-studio/DeskBody';
import { DuncitButton } from '@/components/DuncitButton';
import { PillTabs, type PillTab } from '@/components/PillTabs';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { EcommBrandStatus } from '@/generated/graphql/graphql';
import { useBrandDetails } from '@/hooks/useBrandDetails';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

const LOGO = 64;
type BrandTab = 'overview' | 'analytics' | 'logs';
const TABS: readonly PillTab<BrandTab>[] = [
  { key: 'overview', labelKey: 'partners.brandDetails.tabOverview' },
  { key: 'analytics', labelKey: 'partners.brandDetails.tabAnalytics' },
  { key: 'logs', labelKey: 'partners.brandDetails.tabLogs' },
];

/**
 * Brand Studio → one of the partner's own brands (/products/brands/:id): its
 * status, going live, setup progress and the facts on file, its sales and its
 * activity log, with the doors into setup, products and warehouses. Partner app
 * twin: /ecomm-brand/:brandId.
 */
export function BrandDetailsScreen() {
  const { t } = useTranslation();
  const { params } = useRoute<RouteProp<RootStackParamList, 'BrandDetails'>>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [tab, setTab] = useState<BrandTab>('overview');
  const { brand, error, isLoading, reload } = useBrandDetails(params.id);
  const name = brand?.brand_name || t('partners.ecommBrandPage.untitledBrand');
  const open = (page: BrandPage) => openBrandPage(navigation, params.id, page);
  const approved = brand?.status === EcommBrandStatus.Approved;
  const locked = brand?.status === EcommBrandStatus.Submitted || approved;

  return (
    <StackScreen
      title={brand ? name : t('partners.brandDetails.tabOverview')}
      testID="brand-details-screen"
    >
      <RefreshScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 48,
        }}
      >
        <DeskBody
          isLoading={isLoading}
          error={error}
          isEmpty={!brand}
          emptyTitle={t('partners.brandDetails.notFound')}
          emptyIcon="storefront"
          onRetry={reload}
          testID="brand-details"
        >
          {brand ? (
            <YStack gap={16}>
              <SurfaceCard gap={12} testID="brand-details-header">
                <XStack gap={12} alignItems="center">
                  {brand.logo_url ? (
                    <Image
                      source={{ uri: brand.logo_url }}
                      style={{ width: LOGO, height: LOGO, borderRadius: radii.xs }}
                      accessibilityIgnoresInvertColors
                    />
                  ) : null}
                  <YStack flex={1} minWidth={0} gap={4}>
                    <Text role="heading" fontSize={20} fontWeight="800" color="$color">
                      {name}
                    </Text>
                    {brand.tagline ? (
                      <Text fontSize={13} color="$muted">
                        {brand.tagline}
                      </Text>
                    ) : null}
                    {brand.brand_no ? (
                      <Text fontSize={12} color="$muted">
                        {brand.brand_no}
                      </Text>
                    ) : null}
                  </YStack>
                </XStack>
                <BrandStatusChips brand={brand} request={null} />
                <XStack gap={8} flexWrap="wrap">
                  <DuncitButton
                    label={t(
                      locked
                        ? 'partners.brandDetails.viewSetup'
                        : 'partners.brandDetails.editSetup',
                    )}
                    variant="outline"
                    size="sm"
                    testID="brand-details-setup"
                    onPress={() => open('setup')}
                  />
                  {approved ? (
                    <DuncitButton
                      label={t('partners.ecommBrandPage.products')}
                      variant="outline"
                      size="sm"
                      testID="brand-details-products"
                      onPress={() => open('products')}
                    />
                  ) : null}
                  <DuncitButton
                    label={t('partners.brandDetails.tabWarehouses')}
                    variant="outline"
                    size="sm"
                    testID="brand-details-warehouses"
                    onPress={() => open('settings')}
                  />
                </XStack>
              </SurfaceCard>
              <PillTabs
                tabs={TABS}
                value={tab}
                onChange={setTab}
                ariaLabel={t('partners.brandDetails.tabsLabel')}
                testIDPrefix="brand-details-tab"
              />
              {tab === 'overview' ? (
                <BrandOverview brand={brand} onConnect={() => open('integrations')} />
              ) : null}
              {tab === 'analytics' ? <BrandAnalytics brandId={brand.id} /> : null}
              {tab === 'logs' ? <BrandLogs brandId={brand.id} /> : null}
            </YStack>
          ) : null}
        </DeskBody>
      </RefreshScrollView>
    </StackScreen>
  );
}
