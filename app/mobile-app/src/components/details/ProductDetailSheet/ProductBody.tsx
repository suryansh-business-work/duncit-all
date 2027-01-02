import type { ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { productTermRows } from '@duncit/utils';

import { ProductQuantityBar } from '@/components/details/ProductQuantityBar';
import { ProductReviews } from '@/components/details/ProductReviews';
import { ProductSellerInfo } from '@/components/product-page/ProductSellerInfo';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { useTranslation } from '@/hooks/useTranslation';
import { formatDate } from '@/utils/date-format';
import { formatRupees, productSpecs } from '@/utils/product-specs';
import { BrandPill, ProductGallery, ProductInfoCard, VariantChips } from './parts';
import type { Product, Variant } from './types';

const SHADOW_OFFSET = { width: 0, height: 8 };

export interface BodyProps {
  product: Product | null;
  variants: Variant[];
  selectedVariantId: string | null;
  onSelectVariant: (id: string) => void;
  images: string[];
  price: number;
  /** This item's own MRP when it is above the price, else 0. */
  mrp: number;
  brandId: string | null;
  selectedVariant: Variant | null;
  quantity: number;
  maxQuantity: number;
  readOnly?: boolean;
  onUpdateQuantity?: (quantity: number) => void;
  onZoom: (index: number) => void;
  onOpenBrand: (brandId: string) => void;
  /** Rendered under the description card (where mWeb shows its pod notice). */
  notice?: ReactNode;
}

/**
 * The loaded product, as mWeb's product page lays it out: the gallery, name and
 * price, the variant and brand pills, the description card and the reviews —
 * with the add / quantity control in a bottom bar beside the price. Renders
 * nothing until the product has arrived.
 */
export function ProductBody({
  product,
  variants,
  selectedVariantId,
  onSelectVariant,
  images,
  price,
  mrp,
  brandId,
  selectedVariant,
  quantity,
  maxQuantity,
  readOnly,
  onUpdateQuantity,
  onZoom,
  onOpenBrand,
  notice,
}: Readonly<BodyProps>) {
  const { t } = useTranslation();
  if (!product) return null;
  const description = product.description || product.short_description;
  // Specs reflect the selected variant's colour/size when one is chosen.
  const specs = [
    ...productSpecs(selectedVariant ? { ...product, ...selectedVariant } : product),
    ...productTermRows(product, { t, formatDate }),
  ];
  // The bar only exists while there is something to buy with it.
  const canBuy = !readOnly && !!onUpdateQuantity;

  return (
    <YStack flex={1}>
      <RefreshScrollView paddingHorizontal={16}>
        <YStack gap={16} paddingBottom={24}>
          {images.length > 0 ? <ProductGallery images={images} onZoom={onZoom} /> : null}
          <YStack gap={6}>
            <Text
              role="heading"
              testID="product-detail-name"
              fontSize={22}
              fontWeight="600"
              color="$color"
            >
              {product.product_name}
            </Text>
            <XStack alignItems="baseline" gap={8}>
              <Text testID="product-detail-price" fontSize={20} fontWeight="700" color="$color">
                {formatRupees(price)}
              </Text>
              {mrp > 0 ? (
                <Text fontSize={13} color="$muted" textDecorationLine="line-through">
                  {t('mweb.productDetailPage.mrp', { vars: { amount: formatRupees(mrp) } })}
                </Text>
              ) : null}
            </XStack>
          </YStack>
          <VariantChips
            variants={variants}
            selectedVariantId={selectedVariantId}
            onSelectVariant={onSelectVariant}
          />
          {product.brand_name ? (
            <BrandPill brandId={brandId} brandName={product.brand_name} onOpenBrand={onOpenBrand} />
          ) : null}
          <ProductInfoCard
            description={description || t('mweb.productDetailPage.noDescription')}
            specs={specs}
          />
          <ProductSellerInfo terms={product.pod_shop_terms} withDelivery />
          {notice}
          <ProductReviews productId={product.id} />
        </YStack>
      </RefreshScrollView>
      {canBuy ? (
        <XStack
          alignItems="center"
          gap={16}
          marginHorizontal={16}
          marginBottom={8}
          padding={10}
          paddingLeft={16}
          borderRadius={24}
          borderWidth={1}
          borderColor="$borderColor"
          backgroundColor="$surface"
          shadowColor="#000000"
          shadowOpacity={0.12}
          shadowRadius={16}
          shadowOffset={SHADOW_OFFSET}
        >
          <Text fontSize={18} fontWeight="700" color="$color">
            {formatRupees(price)}
          </Text>
          <YStack flex={1}>
            {/* Keyed by the variant: switching to another one's count is not an add or a remove. */}
            <ProductQuantityBar
              key={selectedVariantId ?? 'base'}
              name={product.product_name}
              quantity={quantity}
              maxQuantity={maxQuantity}
              readOnly={readOnly}
              onUpdate={onUpdateQuantity}
            />
          </YStack>
        </XStack>
      ) : null}
    </YStack>
  );
}
