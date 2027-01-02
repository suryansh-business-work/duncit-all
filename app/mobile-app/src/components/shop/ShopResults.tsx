import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useWindowDimensions } from 'react-native';
import { Spinner, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { canOrderProduct, formatMoney } from '@duncit/utils';

import { RiseItem } from '@/animations/RiseItem';
import { EmptyState } from '@/components/EmptyState';
import { NoticeCard } from '@/components/attendance/NoticeCard';
import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { ShopProductCard } from '@/components/shop/ShopProductCard';
import { useLoadingRegion } from '@/components/Skeleton';
import { usePublicFinance } from '@/hooks/usePublicFinance';
import { useQuickAddToCart } from '@/hooks/useQuickAddToCart';
import { useShopOrdering } from '@/hooks/useShopOrdering';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import type { ShopProduct } from '@/screens/ShopScreen';

/** From this width the grid takes a third column, as mWeb's does. */
const WIDE = 600;
/** Each cell's own side padding: half the gap between two columns. */
const HALF_GAP = 5;

interface Props {
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  products: ShopProduct[];
}

/** What is under the Pod Shop's tools: the "Coming soon" note while ordering is
 * closed, then the product grid (or why there is none), with the quick-add
 * control on each card. */
export function ShopResults({ loading, failed, onRetry, products }: Readonly<Props>) {
  const { t } = useTranslation();
  const loadingRegion = useLoadingRegion();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { width } = useWindowDimensions();
  const { currency } = usePublicFinance();
  const ordering = useShopOrdering();
  const { addingId, notice, cartReady, lineOf, setQuantity } = useQuickAddToCart();
  const cell = width >= WIDE ? '33.33%' : '50%';
  const priceFormat = (amount: number) =>
    formatMoney(amount, {
      symbol: currency,
      decimals: Number.isInteger(amount) ? 0 : 2,
      grouping: false,
    });

  let body;
  if (loading) {
    body = (
      <YStack alignItems="center" paddingVertical={48} testID="shop-loading">
        <Spinner {...loadingRegion} size="large" />
      </YStack>
    );
  } else if (failed) {
    body = (
      <YStack padding={24} paddingHorizontal={spacing.screen}>
        <LoadErrorNotice
          testID="shop-error"
          message={t('mweb.shop.loadError')}
          retryLabel={t('mweb.shop.retry')}
          onRetry={onRetry}
        />
      </YStack>
    );
  } else if (products.length === 0) {
    body = <EmptyState testID="shop-empty" icon="search-off" title={t('mweb.shop.emptyState')} />;
  } else {
    body = (
      <YStack gap={12}>
        {notice ? (
          <YStack paddingHorizontal={spacing.screen}>
            <NoticeCard testID="shop-quick-add-notice" tone={notice.tone} title={notice.message} />
          </YStack>
        ) : null}
        {/* 7 + each cell's 5 = 12 at the sides, and 10 between columns. */}
        <XStack testID="shop-product-grid" flexWrap="wrap" paddingHorizontal={8} rowGap={24}>
          {products.map((product, index) => {
            const line = lineOf(product.id);
            return (
              <YStack key={product.id} width={cell} paddingHorizontal={HALF_GAP}>
                <RiseItem index={index}>
                  <ShopProductCard
                    product={product}
                    priceFormat={priceFormat}
                    quantity={line?.quantity ?? 0}
                    max={line?.max_quantity ?? product.pod_available_count}
                    adding={addingId === product.id}
                    cartReady={cartReady}
                    comingSoon={!canOrderProduct(ordering, product.id)}
                    onOpen={(productId) => navigation.navigate('ProductDetail', { productId })}
                    onQuantity={setQuantity}
                  />
                </RiseItem>
              </YStack>
            );
          })}
        </XStack>
      </YStack>
    );
  }

  return (
    <YStack gap={16}>
      {ordering.open ? null : (
        <YStack paddingHorizontal={spacing.screen}>
          <NoticeCard
            testID="shop-soon-banner"
            tone="note"
            title={`${t('mweb.shop.comingSoon')}. ${t('mweb.shop.comingSoonNote')}`}
          />
        </YStack>
      )}
      {body}
    </YStack>
  );
}
