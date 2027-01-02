import { useEffect } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { ProductDialogs } from '@/components/brand-products/ProductDialogs';
import { ProductRow } from '@/components/brand-products/ProductRow';
import { useProductActions } from '@/components/brand-products/useProductActions';
import { DeskBody } from '@/components/brand-studio/DeskBody';
import { DeskNotice } from '@/components/brand-studio/DeskNotice';
import { DeskPager } from '@/components/brand-studio/DeskPager';
import { DeskSearch } from '@/components/brand-studio/DeskSearch';
import { DuncitButton } from '@/components/DuncitButton';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useBrandProducts } from '@/hooks/useBrandProducts';
import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { fireAndForget } from '@/utils/fire-and-forget';

const SAVED_NOTICE = {
  submitted: 'partners.listProductsPage.submittedNotice',
  updated: 'partners.listProductsPage.updatedNotice',
} as const;

/**
 * Brand Studio → one brand's products (/ecomm-brand/:brandId/products): the
 * listings with where each stands, its stock, and everything a partner can do
 * to one. mWeb twin: brand-studio-page (products), on the Partner app's rules.
 */
export function BrandProductsScreen() {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const { brandId, notice } = useRoute<RouteProp<RootStackParamList, 'BrandProducts'>>().params;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const desk = useBrandProducts(brandId);
  const { say } = desk;
  // The editor returns here once a listing is sent: say so above the list.
  useEffect(() => {
    if (!notice) return;
    say({ tone: 'success', text: t(SAVED_NOTICE[notice]) });
    navigation.setParams({ notice: undefined });
  }, [notice, say, t, navigation]);
  const actions = useProductActions(desk, {
    onEdit: (productId) => navigation.navigate('BrandProductEditor', { brandId, productId }),
    onSettings: (productId) => navigation.navigate('BrandProductSettings', { brandId, productId }),
  });
  // Back from the editor or the settings: show what was saved there.
  useRefetchOnFocus(desk.refetch, 'BrandProducts');

  return (
    <StackScreen
      title={t('partners.listProductsPage.brandProducts')}
      testID="brand-products-screen"
    >
      <RefreshScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 48,
        }}
      >
        <YStack gap={16}>
          <Text fontSize={13} color="$muted">
            {t('partners.listProductsPage.productsIntro')}
          </Text>
          <XStack>
            <DuncitButton
              label={t('partners.listProductsPage.addProduct')}
              icon={<MaterialIcons name="add" size={18} color={onPrimary} />}
              testID="brand-products-add"
              onPress={() => navigation.navigate('BrandProductEditor', { brandId })}
            />
          </XStack>
          <DeskSearch
            value={desk.search}
            onChange={desk.setSearch}
            label={t('partners.listProductsPage.searchListings')}
            testID="brand-products-search"
          />
          <DeskNotice notice={desk.notice} testID="brand-products-notice" />
          <DeskBody
            isLoading={desk.isLoading}
            error={desk.error}
            isEmpty={desk.rows.length === 0}
            emptyTitle={t('partners.listProductsPage.noProductListingsYet')}
            emptyIcon="inventory-2"
            onRetry={desk.reload}
            testID="brand-products"
          >
            <SurfaceCard padding={0} paddingVertical={4} overflow="hidden">
              {desk.rows.map((product, index) => (
                <YStack
                  key={product.id}
                  borderTopWidth={index === 0 ? 0 : 1}
                  borderColor="$borderColor"
                >
                  <ProductRow
                    product={product}
                    request={desk.deletionFor(product)}
                    busy={desk.busy}
                    onOpen={() =>
                      navigation.navigate('BrandProductDetail', { brandId, productId: product.id })
                    }
                    onMenu={() => actions.openMenu(product)}
                    onSaveQuantity={(quantity) =>
                      fireAndForget(desk.saveQuantity(product, quantity))
                    }
                  />
                </YStack>
              ))}
            </SurfaceCard>
            <DeskPager
              page={desk.page}
              pages={desk.pages}
              onPage={desk.setPage}
              testID="brand-products-pager"
            />
          </DeskBody>
        </YStack>
      </RefreshScrollView>
      <ProductDialogs desk={desk} actions={actions} />
    </StackScreen>
  );
}
