import { Image, Linking } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, XStack, YStack } from 'tamagui';
import { partnerPortalUrl } from '@duncit/onboarding';

import { BrandStatusChips } from '@/components/brand-list/BrandChips';
import { BrandOverview } from '@/components/brand-list/BrandOverview';
import { brandPortalPath } from '@/components/brand-list/brand-actions';
import { DeskBody } from '@/components/brand-studio/DeskBody';
import { DuncitButton } from '@/components/DuncitButton';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { EcommBrandStatus } from '@/generated/graphql/graphql';
import { useBrandDetails } from '@/hooks/useBrandDetails';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { fireAndForget } from '@/utils/fire-and-forget';

const LOGO = 64;

/**
 * Brand Studio → one of the partner's own brands (/products/brands/:id): its
 * status, going live, setup progress and the facts on file, with the doors
 * into setup, products, warehouses and settings. Partner app twin:
 * /ecomm-brand/:brandId (Overview tab).
 */
export function BrandDetailsScreen() {
  const { t } = useTranslation();
  const { params } = useRoute<RouteProp<RootStackParamList, 'BrandDetails'>>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { brand, error, isLoading, reload } = useBrandDetails(params.id);
  const name = brand?.brand_name || t('partners.ecommBrandPage.untitledBrand');
  const open = (key: 'setup' | 'integrations' | 'products' | 'settings') =>
    fireAndForget(Linking.openURL(partnerPortalUrl(brandPortalPath({ id: params.id }, key))));
  const approved = brand?.status === EcommBrandStatus.Approved;
  const locked = brand?.status === EcommBrandStatus.Submitted || approved;

  return (
    <StackScreen
      title={brand ? name : t('partners.brandDetails.tabOverview')}
      testID="brand-details-screen"
    >
      <RefreshScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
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
                      style={{ width: LOGO, height: LOGO, borderRadius: 12 }}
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
                    onPress={() => navigation.navigate('BrandWarehouses')}
                  />
                  <DuncitButton
                    label={t('partners.ecommBrandPage.brandSettings')}
                    variant="outline"
                    size="sm"
                    testID="brand-details-settings"
                    onPress={() => open('settings')}
                  />
                </XStack>
              </SurfaceCard>
              <BrandOverview brand={brand} onConnect={() => open('integrations')} />
            </YStack>
          ) : null}
        </DeskBody>
      </RefreshScrollView>
    </StackScreen>
  );
}
