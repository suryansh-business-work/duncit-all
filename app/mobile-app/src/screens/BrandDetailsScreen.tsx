import { useState } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, XStack, YStack } from 'tamagui';

import { spacing } from '@duncit/auth-tokens';
import { SettingsGroup } from '@/components/account/SettingsGroup';
import { SettingsRow } from '@/components/account/SettingsRow';
import { BrandAnalytics } from '@/components/brand-list/BrandAnalytics';
import { BrandStatusChips } from '@/components/brand-list/BrandChips';
import { BrandLogs } from '@/components/brand-list/BrandLogs';
import { BrandOverview } from '@/components/brand-list/BrandOverview';
import { openBrandPage, type BrandPage } from '@/components/brand-list/brand-pages';
import { BrandAvatar } from '@/components/brand-studio/BrandAvatar';
import { DeskBody } from '@/components/brand-studio/DeskBody';
import { PillTabs, type PillTab } from '@/components/PillTabs';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { EcommBrandStatus } from '@/generated/graphql/graphql';
import { useBrandDetails } from '@/hooks/useBrandDetails';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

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
  const subtitle = [brand?.tagline, brand?.brand_no].filter(Boolean).join(' · ');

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
                  <BrandAvatar name={name} logoUrl={brand.logo_url} />
                  <YStack flex={1} minWidth={0} gap={2}>
                    <Text role="heading" fontSize={20} fontWeight="800" color="$color">
                      {name}
                    </Text>
                    {subtitle ? (
                      <Text fontSize={13} color="$muted">
                        {subtitle}
                      </Text>
                    ) : null}
                  </YStack>
                </XStack>
                <BrandStatusChips brand={brand} request={null} />
              </SurfaceCard>
              <SettingsGroup>
                {approved ? (
                  <SettingsRow
                    icon="inventory-2"
                    title={t('partners.ecommBrandPage.products')}
                    testID="brand-details-products"
                    onPress={() => open('products')}
                  />
                ) : null}
                <SettingsRow
                  icon="warehouse"
                  title={t('partners.brandDetails.tabWarehouses')}
                  testID="brand-details-warehouses"
                  onPress={() => open('settings')}
                />
                <SettingsRow
                  icon="edit"
                  title={t(
                    locked ? 'partners.brandDetails.viewSetup' : 'partners.brandDetails.editSetup',
                  )}
                  testID="brand-details-setup"
                  onPress={() => open('setup')}
                />
                <SettingsRow
                  icon="settings"
                  title={t('partners.ecommBrandPage.brandSettings')}
                  testID="brand-details-settings"
                  onPress={() => open('settings')}
                />
              </SettingsGroup>
              <PillTabs
                tabs={TABS}
                value={tab}
                onChange={setTab}
                ariaLabel={t('partners.brandDetails.tabsLabel')}
                testIDPrefix="brand-details-tab"
                underline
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
