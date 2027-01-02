import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import { listingDeliveryLabel, variantParcelLine } from '@duncit/forms/schemas';
import { formatINR } from '@duncit/utils';

import { AppImage } from '@/components/AppImage';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { BrandProduct } from '@/hooks/useBrandProducts';
import { useTranslation } from '@/hooks/useTranslation';
import { ListingStateChip } from '../ListingStateChip';

const THUMB = 72;
type Variant = NonNullable<BrandProduct['variants']>[number];
type Category = NonNullable<BrandProduct['categories']>[number];

/** "Pets › Dogs › Treats", falling back to a plain word when the names are gone. */
const categoryPath = (category: Category) =>
  [category.super_category_name, category.category_name, category.sub_category_name]
    .filter(Boolean)
    .join(' › ');

interface VariantProps {
  variant: Variant;
  product: BrandProduct;
  index: number;
}

function VariantFacts({ variant, product, index }: Readonly<VariantProps>) {
  const { t } = useTranslation();
  const line = [
    formatINR(variant.unit_cost ?? 0),
    t('partners.listProductsPage.inStock', { vars: { count: variant.inventory_count ?? 0 } }),
    variant.size_label &&
      t('partners.listProductsPage.sizeValue', { vars: { size: variant.size_label } }),
  ];
  return (
    <SurfaceCard gap={spacing.sm} testID={`product-variant-${index}`}>
      <Text fontSize={14} fontWeight="700" color="$color">
        {variant.option_label ||
          t('partners.listProductsPage.variantNumber', { vars: { number: index + 1 } })}
      </Text>
      <XStack gap={8} flexWrap="wrap">
        {(variant.images ?? []).map((url) => (
          <AppImage
            key={url}
            source={{ uri: url }}
            accessibilityLabel={t('partners.listProductsPage.variant')}
            style={{ width: THUMB, height: THUMB, borderRadius: radii.xs }}
          />
        ))}
      </XStack>
      {variant.description ? (
        <Text fontSize={13} color="$muted">
          {variant.description}
        </Text>
      ) : null}
      <Text fontSize={13} color="$color">
        {line.filter(Boolean).join(' · ')}
      </Text>
      <Text fontSize={12} color="$muted">
        {variantParcelLine(t, product, variant)}
      </Text>
    </SurfaceCard>
  );
}

/** What is on file for one listing. Web twin: ProductDetailView. */
export function ProductFacts({ product }: Readonly<{ product: BrandProduct }>) {
  const { t } = useTranslation();
  const variants = product.variants ?? [];
  return (
    <YStack gap={spacing.md} testID="product-facts">
      <SurfaceCard gap={12}>
        <XStack alignItems="center" justifyContent="space-between" gap={12}>
          <Text role="heading" flex={1} fontSize={18} fontWeight="700" color="$color">
            {product.product_name}
          </Text>
          <ListingStateChip product={product} />
        </XStack>
        {(product.categories ?? []).map((category) => (
          <Text key={category.sub_category_id} fontSize={13} color="$muted">
            {categoryPath(category) || t('partners.listProductsPage.category')}
          </Text>
        ))}
        {product.description ? (
          <Text fontSize={14} color="$color">
            {product.description}
          </Text>
        ) : null}
        <Text fontSize={13} color="$color">
          {t('partners.listProductsPage.deliveryAndCommission', {
            vars: {
              method: listingDeliveryLabel(t, product.delivery_target),
              percent: product.commission_pct ?? 0,
            },
          })}
        </Text>
        {product.listing_review_notes ? (
          <Text fontSize={13} color="$color" testID="product-review-notes">
            {t('partners.listProductsPage.reviewNotes', {
              vars: { notes: product.listing_review_notes },
            })}
          </Text>
        ) : null}
      </SurfaceCard>
      <Text role="heading" fontSize={15} fontWeight="700" color="$color">
        {t('partners.listProductsPage.variantsCount', { vars: { count: variants.length } })}
      </Text>
      {variants.map((variant, index) => (
        <VariantFacts
          key={variant.sku || variant.option_label}
          variant={variant}
          product={product}
          index={index}
        />
      ))}
    </YStack>
  );
}
