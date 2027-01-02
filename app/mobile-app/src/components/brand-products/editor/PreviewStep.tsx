import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import {
  listingDeliveryLabel,
  variantParcelLine,
  variantValuesKey,
  type ProductListingValues,
} from '@duncit/forms/schemas';
import { formatINR } from '@duncit/utils';

import { AppImage } from '@/components/AppImage';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { BrandWarehouse } from '@/hooks/useBrandWarehouses';
import { useTranslation } from '@/hooks/useTranslation';

const THUMB = 44;
const HERO = 200;

interface Props {
  values: ProductListingValues;
  pickups: BrandWarehouse[];
}

/** Everything the listing will send, read once more before it goes. Web twin: ListProductsPreview. */
export function PreviewStep({ values, pickups }: Readonly<Props>) {
  const { t } = useTranslation();
  const pickup = pickups.find(({ id }) => id === values.pickup_location_id);
  const stock = values.variants.reduce(
    (sum, variant) => sum + (Number(variant.inventory_count) || 0),
    0,
  );
  const method = listingDeliveryLabel(t, values.delivery_target);
  const free = Number(values.free_delivery_above);
  const hero = values.variants.find((variant) => variant.image_urls[0])?.image_urls[0];
  const lines = [
    t('partners.listProductsPage.commissionLine', { vars: { percent: values.commission_pct } }),
    t('partners.listProductsPage.totalStockLine', { vars: { count: stock } }),
    t('partners.listProductsPage.taxPercentValue', { vars: { percent: values.tax_percent } }),
    pickup
      ? t('partners.listProductsPage.deliveryFromLine', {
          vars: { method, address: pickup.nickname, city: pickup.city },
        })
      : t('partners.listProductsPage.deliveryLine', { vars: { method } }),
    values.free_delivery_above === ''
      ? t('partners.listProductsPage.noFreeDelivery')
      : t('partners.listProductsPage.freeDeliveryFrom', { vars: { amount: formatINR(free) } }),
  ];
  return (
    <SurfaceCard gap={16} testID="listing-preview">
      {hero ? (
        <AppImage
          testID="listing-preview-image"
          source={{ uri: hero }}
          style={{ width: '100%', height: HERO, borderRadius: radii.xs }}
        />
      ) : null}
      <YStack gap={4}>
        <Text role="heading" fontSize={18} fontWeight="700" color="$color">
          {values.product_name || t('partners.listProductsPage.productPreview')}
        </Text>
        {values.categories.map((category) => (
          <Text key={category.sub_id} fontSize={13} color="$muted">
            {[category.super_name, category.category_name, category.sub_name]
              .filter(Boolean)
              .join(' › ') || t('partners.listProductsPage.category')}
          </Text>
        ))}
      </YStack>
      <YStack gap={12}>
        {values.variants.map((variant) => (
          <XStack key={variantValuesKey(variant)} gap={12} alignItems="center">
            {values.variants.length > 1 && variant.image_urls[0] ? (
              <AppImage
                source={{ uri: variant.image_urls[0] }}
                style={{ width: THUMB, height: THUMB, borderRadius: radii.xs }}
              />
            ) : null}
            <YStack flex={1} minWidth={0} gap={2}>
              <Text fontSize={14} fontWeight="700" color="$color">
                {variant.option_label || t('partners.listProductsPage.defaultVariant')}
              </Text>
              <Text fontSize={13} color="$color">
                {formatINR(Number(variant.unit_cost) || 0)} ·{' '}
                {t('partners.listProductsPage.inStock', {
                  vars: { count: Number(variant.inventory_count) || 0 },
                })}
              </Text>
              <Text fontSize={12} color="$muted">
                {variantParcelLine(t, values, variant)}
              </Text>
            </YStack>
          </XStack>
        ))}
      </YStack>
      <YStack gap={4}>
        {lines.map((line) => (
          <Text key={line} fontSize={13} color="$color">
            {line}
          </Text>
        ))}
      </YStack>
    </SurfaceCard>
  );
}
