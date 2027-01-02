import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { ScrollView, Text, XStack, YStack } from 'tamagui';

import { AIRY_SPACE } from '@/components/ui-standard';
import { SurfaceCard } from '@/components/SurfaceCard';
import { NESTED_SCROLL_HEIGHT } from '@/constants/nested-scroll';
import type { PodDetail } from '@/hooks/useDetails';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { useShopOrdering } from '@/hooks/useShopOrdering';
import { canOrderProduct } from '@duncit/utils';
import { PodShopProductRow } from './PodShopProductRow';
import { PodShopFooter, PodShopHeader } from './PodShopParts';
import { ProductDetailSheet, type VariantPick } from './ProductDetailSheet';

interface PodShopProps {
  pod: PodDetail;
  selectedProducts: Record<string, number>;
  onSelectionChange: (next: Record<string, number>) => void;
  /** Variant-aware total for this pod's selection (base + variant lines). */
  selectedTotal?: number;
  /** A variant line change from the detail sheet (row + picked variant + qty). */
  onVariantQuantity?: (row: any, variant: VariantPick, quantity: number) => void;
  /** The pod owner closed the shop (products_enabled === false). Add-to-cart works
   * for members and visitors alike until the pod is over. */
  readOnly?: boolean;
  /** The pod is over: a read-only "What was on offer" — names and prices, no stock, cart or total. */
  isExpired?: boolean;
  /** Inside the Pod Shop | Pod Rent card (or its sheet): no card or header of its own. */
  embedded?: boolean;
}

/** An embedded shop sits flat inside its host card. */
const EMBEDDED_CARD = { padding: 0, borderWidth: 0, backgroundColor: 'transparent' } as const;

/** Pod Shop — lists the pod's real products with buyer selection (checkbox +
 * quantity steppers) tracked as a `{ productId: qty }` map, plus a running
 * selected-total. RN port of mWeb's PodCommercePreview; only real products, no
 * perks/placeholder data. */
export function PodShop({
  pod,
  selectedProducts,
  onSelectionChange,
  selectedTotal,
  onVariantQuantity,
  readOnly = false,
  isExpired = false,
  embedded = false,
}: Readonly<PodShopProps>) {
  const { muted } = useThemeColors();
  const listingOnly = readOnly || isExpired;
  // View only until ordering opens; the server refuses it at checkout too.
  const { t } = useTranslation();
  const ordering = useShopOrdering();
  const comingSoon = !listingOnly && !ordering.open;
  const [infoProductId, setInfoProductId] = useState<string | null>(null);
  const products = pod.product_requests ?? [];
  const baseTotal = products.reduce(
    (sum, item) => sum + (selectedProducts[item.product_id] ?? 0) * Number(item.unit_cost ?? 0),
    0,
  );
  // The variant-aware total from the cart wins when provided.
  const shownTotal = selectedTotal ?? baseTotal;
  const selectedCount = Object.values(selectedProducts).filter((qty) => qty > 0).length;

  const updateQuantity = (productId: string, quantity: number) => {
    const next = { ...selectedProducts };
    if (quantity <= 0) delete next[productId];
    else next[productId] = quantity;
    onSelectionChange(next);
  };

  const infoProduct = products.find((item) => item.product_id === infoProductId);
  const infoMax = Number(infoProduct?.available_count ?? infoProduct?.quantity ?? 0);
  const onUpdateInfoLine = infoProductId
    ? (quantity: number, variant: VariantPick | null) => {
        if (variant && onVariantQuantity && infoProduct) {
          onVariantQuantity(infoProduct, variant, quantity);
          return;
        }
        updateQuantity(infoProductId, quantity);
      }
    : undefined;

  return (
    <SurfaceCard
      marginHorizontal={embedded ? 0 : AIRY_SPACE.gutter}
      gap={12}
      testID="pod-shop"
      {...(embedded ? EMBEDDED_CARD : {})}
    >
      {embedded ? null : (
        <PodShopHeader
          isExpired={isExpired}
          open={!!pod.products_enabled}
          comingSoon={comingSoon}
        />
      )}

      {products.length === 0 ? (
        <XStack gap={8} alignItems="center" testID="pod-shop-empty">
          <MaterialIcons name="info-outline" size={16} color={muted} />
          <Text fontSize={13.5} color="$muted">
            No products available yet.
          </Text>
        </XStack>
      ) : (
        // A capped box with its own scroll, so a big shop never stretches the page.
        <ScrollView nestedScrollEnabled maxHeight={NESTED_SCROLL_HEIGHT} testID="pod-shop-products">
          <YStack gap={8}>
            {products.map((product) => (
              <PodShopProductRow
                key={product.product_id}
                product={product}
                quantity={selectedProducts[product.product_id] ?? 0}
                onUpdate={updateQuantity}
                onInfo={setInfoProductId}
                readOnly={listingOnly}
                isExpired={isExpired}
                comingSoon={!canOrderProduct(ordering, product.product_id)}
              />
            ))}
          </YStack>
        </ScrollView>
      )}

      {comingSoon ? (
        <Text testID="pod-shop-soon-note" fontSize={12.5} color="$muted">
          {t('mweb.shop.comingSoonNote')}
        </Text>
      ) : null}

      {products.length > 0 && !isExpired ? (
        <PodShopFooter readOnly={readOnly} selectedCount={selectedCount} total={shownTotal} />
      ) : null}

      <ProductDetailSheet
        productId={infoProductId}
        onClose={() => setInfoProductId(null)}
        selection={selectedProducts}
        maxQuantity={infoMax}
        readOnly={listingOnly || (!!infoProductId && !canOrderProduct(ordering, infoProductId))}
        onUpdateLine={onUpdateInfoLine}
      />
    </SurfaceCard>
  );
}
