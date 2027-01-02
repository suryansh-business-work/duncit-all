import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { SimpleBarChart } from '@/components/SimpleBarChart';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useEcommDashboard } from '@/hooks/useStudioDashboards';
import { StatTile } from '@/components/studio';
import { useTranslation } from '@/hooks/useTranslation';
import { RefreshScrollView } from '@/components/PullToRefresh';

/** ecomm studio dashboard — catalogue stats + stock-by-product chart (B3-1). */
export function ProductsManageScreen() {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const showProducts = useFeatureFlag('is_product_visible');
  const { products, isLoading } = useEcommDashboard(showProducts);
  if (!showProducts) {
    return (
      <StackScreen header title={t('mweb.studioOptions.dashboard')} testID="products-manage-screen">
        <YStack paddingVertical={16} paddingHorizontal={spacing.screen}>
          <Text testID="products-unavailable" fontSize={14} color="$muted">
            {t('mweb.productsManage.productFeaturesAreNotAvailableRight')}
          </Text>
        </YStack>
      </StackScreen>
    );
  }
  const totalStock = products.reduce((sum, p) => sum + (p.available_count ?? 0), 0);
  const avgPrice = products.length
    ? Math.round(products.reduce((sum, p) => sum + (p.unit_cost ?? 0), 0) / products.length)
    : 0;
  const stockChart = products
    .slice()
    .sort((a, b) => (b.available_count ?? 0) - (a.available_count ?? 0))
    .slice(0, 6)
    .map((p) => ({ label: String(p.product_name), value: p.available_count ?? 0 }));

  const stats = [
    { label: t('mweb.productsManage.products'), value: products.length },
    { label: t('mweb.productsManage.inStock'), value: totalStock },
    { label: t('mweb.productsManage.avgPrice'), value: `₹${avgPrice}` },
  ];

  return (
    <StackScreen header title={t('mweb.studioOptions.dashboard')} testID="products-manage-screen">
      <RefreshScrollView showsVerticalScrollIndicator={false}>
        <YStack gap={16} paddingVertical={16} paddingHorizontal={spacing.screen} paddingBottom={48}>
          {isLoading ? (
            <Spinner
              role="progressbar"
              aria-label={t('mweb.a11y.loading')}
              testID="ecomm-dashboard-loading"
              color="$primary"
            />
          ) : null}
          <XStack gap={spacing.sm} flexWrap="wrap">
            {stats.map((stat) => (
              <XStack key={stat.label} width="48%">
                <StatTile label={stat.label} value={stat.value} />
              </XStack>
            ))}
          </XStack>
          <SurfaceCard gap={8}>
            <Text
              testID="ecomm-dashboard-stock-title"
              role="heading"
              fontSize={16}
              fontWeight="600"
              color="$color"
            >
              {t('mweb.productsManage.stockByProduct')}
            </Text>
            {stockChart.length === 0 ? (
              <YStack alignItems="center" gap={spacing.sm} paddingVertical={16}>
                <MaterialIcons name="inventory-2" size={48} color={muted} />
                <Text
                  testID="ecomm-dashboard-empty"
                  fontSize={14}
                  color="$muted"
                  textAlign="center"
                >
                  {t('mweb.productsManage.noProductsInCatalogue')}
                </Text>
              </YStack>
            ) : (
              <SimpleBarChart testID="ecomm-stock-chart" data={stockChart} horizontal />
            )}
          </SurfaceCard>
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
