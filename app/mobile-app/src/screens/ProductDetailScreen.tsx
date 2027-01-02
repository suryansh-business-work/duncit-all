import { useState } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { canOrderProduct, productTermRows } from '@duncit/utils';

import { NoticeCard } from '@/components/attendance/NoticeCard';
import { BrandDetailSheet } from '@/components/details/BrandDetailSheet';
import { BrandPill, ProductInfoCard } from '@/components/details/ProductDetailSheet/parts';
import { lineStock } from '@/components/details/ProductDetailSheet/types';
import { ProductReviews } from '@/components/details/ProductReviews';
import { ZoomableImageModal } from '@/components/details/ZoomableImageModal';
import { KeyboardScreen } from '@/components/KeyboardScreen';
import { ProductBuyBar } from '@/components/product-page/ProductBuyBar';
import { ProductFacts } from '@/components/product-page/ProductFacts';
import { ProductHeadline } from '@/components/product-page/ProductHeadline';
import { ProductPageGallery } from '@/components/product-page/ProductPageGallery';
import { ProductSellerInfo } from '@/components/product-page/ProductSellerInfo';
import { ProductTopBar } from '@/components/product-page/ProductTopBar';
import { ProductVariantPills } from '@/components/product-page/ProductVariantPills';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { ProductPodNotice } from '@/components/shop/ProductPodNotice';
import { useLoadingRegion } from '@/components/Skeleton';
import { useProductCartLine } from '@/hooks/useProductCartLine';
import { useProductDetail } from '@/hooks/useProductDetail';
import { useProductPod } from '@/hooks/useProductPod';
import { useShopOrdering } from '@/hooks/useShopOrdering';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { formatDate } from '@/utils/date-format';
import { productSpecs } from '@/utils/product-specs';

/** Standalone product page (Pod Shop browse → tap a product): the photos, then
 * brand, name, price, variant chips, delivery / return / seller and the
 * description, with quantity and "Add to cart" in a bar at the foot. Buying
 * goes through the cheapest live pod that stocks the product. RN twin of
 * mWeb's ProductDetailPage. */
export function ProductDetailScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'ProductDetail'>>();
  const productId = route.params.productId;
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const loadingRegion = useLoadingRegion();
  const [zoomIndex, setZoomIndex] = useState<number | null>(null);
  const [brandOpen, setBrandOpen] = useState<string | null>(null);
  // View only until Duncit can take shop orders: the product shows, buying does not.
  const comingSoon = !canOrderProduct(useShopOrdering(), productId);
  const detail = useProductDetail(productId, 'ProductDetailScreen');
  const { pod, lookup, reload } = useProductPod(productId);
  const { product, selectedVariant, images, price } = detail;
  const maxQuantity = lineStock(selectedVariant, pod?.available_count ?? 0);
  const { lineKey, lineQuantity, updateQuantity } = useProductCartLine(
    productId,
    pod,
    selectedVariant,
    maxQuantity,
  );

  if (!product || detail.error) {
    let state = (
      <Text testID="product-detail-not-found" fontSize={14} color="$muted">
        {t('mweb.productDetailPage.productNotFound')}
      </Text>
    );
    if (detail.error) {
      state = (
        <Text role="alert" testID="product-detail-error" fontSize={14} color="$danger">
          {t('mweb.productDetailPage.loadError')}
        </Text>
      );
    }
    if (detail.isLoading) {
      state = <Spinner {...loadingRegion} testID="product-detail-loading" color="$primary" />;
    }
    return (
      <YStack flex={1} testID="product-detail-screen" backgroundColor="$surface">
        <ProductTopBar productId={productId} />
        <YStack paddingTop={insets.top + 72} paddingHorizontal={spacing.screen}>
          {state}
        </YStack>
      </YStack>
    );
  }

  const brand = product.brand_name ? { id: product.brand_id, name: product.brand_name } : null;
  const specs = [
    ...productSpecs(selectedVariant ? { ...product, ...selectedVariant } : product),
    ...productTermRows(product, { t, formatDate }),
  ];

  // No pod notice while the lookup runs or once a pod is found (mWeb shows none then).
  let notice = null;
  if (comingSoon) {
    notice = (
      <NoticeCard
        testID="product-detail-coming-soon"
        tone="note"
        title={`${t('mweb.shop.comingSoon')}. ${t('mweb.shop.comingSoonNote')}`}
      />
    );
  } else if (pod == null && lookup !== 'loading') {
    notice = <ProductPodNotice failed={lookup === 'failed'} onRetry={reload} />;
  }

  return (
    <YStack flex={1} testID="product-detail-screen" backgroundColor="$surface">
      <KeyboardScreen rise>
        <RefreshScrollView flex={1} keyboardShouldPersistTaps="handled">
          <YStack>
            {images.length > 0 ? (
              <ProductPageGallery
                key={selectedVariant?.id ?? 'base'}
                images={images}
                alt={product.product_name}
                onZoom={setZoomIndex}
              />
            ) : (
              <YStack height={insets.top + 96} />
            )}
            <ProductTopBar productId={productId} name={product.product_name} />
          </YStack>
          <YStack
            marginTop={-22}
            borderTopLeftRadius={24}
            borderTopRightRadius={24}
            backgroundColor="$surface"
            paddingHorizontal={spacing.screen}
            paddingTop={20}
            paddingBottom={pod ? 20 : insets.bottom + 20}
            gap={spacing.md}
          >
            <ProductHeadline
              brandName={brand?.name}
              name={product.product_name}
              price={price}
              mrp={detail.mrp}
            />
            {selectedVariant ? (
              <ProductVariantPills
                variants={detail.variants}
                selectedId={selectedVariant.id}
                onSelect={detail.pickVariant}
              />
            ) : null}
            {brand ? (
              <BrandPill
                outlined
                brandId={brand.id}
                brandName={brand.name}
                onOpenBrand={setBrandOpen}
              />
            ) : null}
            <ProductFacts
              line={
                pod
                  ? {
                      product_id: productId,
                      pod_id: pod.pod_id,
                      ...(selectedVariant ? { variant_id: selectedVariant.id } : {}),
                    }
                  : null
              }
              returnDays={product.return_window_days}
              terms={product.pod_shop_terms}
              brand={brand}
              onBrand={setBrandOpen}
            />
            <ProductInfoCard
              description={
                product.description ||
                product.short_description ||
                t('mweb.productDetailPage.noDescription')
              }
              specs={specs}
            />
            <ProductSellerInfo terms={product.pod_shop_terms} />
            {notice}
            <ProductReviews productId={product.id} />
          </YStack>
        </RefreshScrollView>
        {pod ? (
          <ProductBuyBar
            // One bar per cart line: another variant is another line, not this one emptied.
            key={`${pod.pod_id}:${lineKey}`}
            name={product.product_name}
            price={price}
            inCart={lineQuantity}
            maxQuantity={maxQuantity}
            comingSoon={comingSoon}
            onUpdate={updateQuantity}
          />
        ) : null}
      </KeyboardScreen>
      <ZoomableImageModal images={images} index={zoomIndex} onClose={() => setZoomIndex(null)} />
      <BrandDetailSheet brandId={brandOpen} onClose={() => setBrandOpen(null)} />
    </YStack>
  );
}
