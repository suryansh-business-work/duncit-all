import { useState, type ReactNode } from 'react';
import { Modal } from 'react-native';
import { ModalSafeArea } from '@/components/ModalSafeArea';
import { Spinner, Text, XStack, YStack } from 'tamagui';

import { KeyboardScreen } from '@/components/KeyboardScreen';
import { ModalThemeScope } from '@/components/ModalThemeScope';
import { BrandDetailSheet } from '@/components/details/BrandDetailSheet';
import { HeroButton } from '@/components/details/DetailHero/HeroButton';
import { ZoomableImageModal } from '@/components/details/ZoomableImageModal';
import { useProductDetail } from '@/hooks/useProductDetail';
import { selectionKey } from '@/utils/product-selection';
import { useTranslation } from '@/hooks/useTranslation';
import { ProductBody } from './ProductBody';
import { lineStock, variantLabel, type VariantPick } from './types';
import { useLoadingRegion } from '@/components/Skeleton';

interface Props {
  productId: string | null;
  onClose: () => void;
  /** The pod's selection map (composite keys) — the sheet reads its own line. */
  selection?: Record<string, number>;
  /** Pod-level stock cap (stocked − sold) — bounds every variant of this product. */
  maxQuantity?: number;
  /** Update the active line (base or picked variant); 0 removes it. */
  onUpdateLine?: (quantity: number, variant: VariantPick | null) => void;
  /** View-only once the viewer has already booked this pod (no re-selecting). */
  readOnly?: boolean;
  /** Shown under the description — e.g. why the product cannot be bought here. */
  notice?: ReactNode;
}

/** Product-detail sheet opened from the Pod Shop info icon — laid out like
 * mWeb's product page (round back button, gallery, name, price, pills,
 * description card, bottom buy bar), fetched on demand for any signed-in user
 * (RN twin of mWeb's ProductDetailDialog / ProductDetailPage). */
export function ProductDetailSheet({
  productId,
  onClose,
  selection,
  maxQuantity = 0,
  onUpdateLine,
  readOnly,
  notice,
}: Readonly<Props>) {
  const loadingRegion = useLoadingRegion();
  const { t } = useTranslation();
  const [zoomIndex, setZoomIndex] = useState<number | null>(null);
  const [brandOpen, setBrandOpen] = useState<string | null>(null);
  const { product, isLoading, error, variants, selectedVariant, images, price, mrp, pickVariant } =
    useProductDetail(productId, 'ProductDetailSheet');
  // Non-empty only when the product carries a brand link → the brand is tappable.
  const brandId = product?.brand_id ?? null;
  const stock = lineStock(selectedVariant, maxQuantity);
  const activePick: VariantPick | null = selectedVariant
    ? {
        id: selectedVariant.id,
        label: variantLabel(selectedVariant),
        unit_cost: Number(selectedVariant.unit_cost ?? product?.unit_cost ?? 0),
        image_url: selectedVariant.images?.[0] ?? product?.image_url ?? '',
        max: stock,
      }
    : null;
  const lineQuantity = productId
    ? (selection?.[selectionKey(productId, activePick?.id ?? null)] ?? 0)
    : 0;

  // Body variants hoisted to consts so the render tree keeps flat (non-nested)
  // ternaries — identical branches, same scope.
  const loadedBody = error ? (
    <Text role="alert" testID="product-detail-error" padding={24} color="$danger">
      {t('mweb.productDetailPage.loadError')}
    </Text>
  ) : (
    <ProductBody
      product={product}
      variants={variants}
      selectedVariantId={selectedVariant?.id ?? null}
      onSelectVariant={pickVariant}
      images={images}
      price={price}
      mrp={mrp}
      brandId={brandId}
      selectedVariant={selectedVariant}
      quantity={lineQuantity}
      maxQuantity={stock}
      readOnly={readOnly}
      notice={notice}
      onUpdateQuantity={onUpdateLine ? (next) => onUpdateLine(next, activePick) : undefined}
      onZoom={setZoomIndex}
      onOpenBrand={setBrandOpen}
    />
  );

  return (
    <Modal visible={!!productId} transparent animationType="slide" onRequestClose={onClose}>
      <ModalThemeScope>
        <KeyboardScreen>
          <YStack flex={1} backgroundColor="$background" testID="product-detail-sheet">
            <ModalSafeArea edges={['top', 'bottom']} style={{ flex: 1 }}>
              <XStack paddingHorizontal={16} paddingVertical={8}>
                <HeroButton
                  testID="product-detail-close"
                  icon="arrow-back"
                  label={t('mweb.common.close')}
                  onPress={onClose}
                />
              </XStack>

              {isLoading ? (
                <YStack padding={32} alignItems="center">
                  <Spinner {...loadingRegion} testID="product-detail-loading" color="$primary" />
                </YStack>
              ) : (
                loadedBody
              )}
            </ModalSafeArea>
          </YStack>
        </KeyboardScreen>
        <ZoomableImageModal images={images} index={zoomIndex} onClose={() => setZoomIndex(null)} />
        <BrandDetailSheet brandId={brandOpen} onClose={() => setBrandOpen(null)} />
      </ModalThemeScope>
    </Modal>
  );
}
