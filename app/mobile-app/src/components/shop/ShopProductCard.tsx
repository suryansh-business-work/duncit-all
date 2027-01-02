import { StyleSheet, Vibration } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { AppImage } from '@/components/AppImage';
import { cartControlLabels } from '@/components/cart/cartControlLabels';
import { PHOTO_RATIO, ShopCardOverlay } from '@/components/shop/ShopCardOverlay';
import type { ShopProduct } from '@/screens/ShopScreen';
import { useCartControlNotice } from '@/hooks/useCartControlNotice';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  product: ShopProduct;
  priceFormat: (amount: number) => string;
  /** How many of it the cart holds on the line this card steps (0 when none). */
  quantity: number;
  /** The most that line may hold. */
  max: number;
  /** The first add is still resolving its pod. */
  adding: boolean;
  /** The saved cart has been read back — until then a quantity arriving is not an add. */
  cartReady: boolean;
  /** View only until ordering opens: nothing goes into the cart. */
  comingSoon?: boolean;
  onOpen: (productId: string) => void;
  onQuantity: (product: ShopProduct, next: number) => void;
}

const styles = StyleSheet.create({ photo: { width: '100%', height: '100%' } });

/** One product tile in the Pod Shop grid — a tall photo, then brand, name and
 * price. Tapping opens the product page; the control on the photo quick-adds
 * via the cheapest pod (with a light haptic), then steps or removes that same
 * cart line. RN twin of mWeb's ShopProductCard. */
export function ShopProductCard({
  product,
  priceFormat,
  quantity,
  max,
  adding,
  cartReady,
  comingSoon = false,
  onOpen,
  onQuantity,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { warning } = useThemeColors();
  const labels = cartControlLabels(t, product.product_name);
  const notice = useCartControlNotice(quantity, cartReady);
  const imageUrl = product.image_url || product.images[0] || '';
  const summary = product.review_summary;
  const hasRating = !!summary && summary.total > 0;
  const outOfStock = product.pod_available_count <= 0;
  const change = (next: number) => {
    if (next > quantity) Vibration.vibrate(8);
    onQuantity(product, next);
  };
  return (
    <YStack>
      <YStack
        testID={`shop-product-${product.id}`}
        role="button"
        tabIndex={0}
        aria-label={t('mweb.checkout.viewProduct', { vars: { name: product.product_name } })}
        onPress={() => onOpen(product.id)}
        pressStyle={PRESS_STYLE.surface}
      >
        <YStack
          aspectRatio={PHOTO_RATIO}
          borderRadius={radii.xs}
          overflow="hidden"
          backgroundColor="$soft"
        >
          {imageUrl ? (
            <AppImage source={{ uri: imageUrl }} style={styles.photo} resizeMode="cover" />
          ) : null}
        </YStack>
        <YStack paddingTop={8}>
          {product.brand_name ? (
            <Text
              fontSize={11}
              letterSpacing={0.66}
              textTransform="uppercase"
              color="$muted"
              numberOfLines={1}
            >
              {product.brand_name}
            </Text>
          ) : null}
          <Text
            testID={`shop-product-name-${product.id}`}
            fontSize={14}
            lineHeight={19}
            color="$color"
            numberOfLines={1}
          >
            {product.product_name}
          </Text>
          <XStack alignItems="center" justifyContent="space-between" gap={8} marginTop={2}>
            <Text
              testID={`shop-product-price-${product.id}`}
              fontSize={15}
              fontWeight="700"
              color="$color"
            >
              {priceFormat(product.unit_cost)}
            </Text>
            {hasRating ? (
              <XStack testID={`shop-product-rating-${product.id}`} alignItems="center" gap={2}>
                <MaterialIcons name="star" size={14} color={warning} />
                <Text fontSize={12} fontWeight="700" color="$color">
                  {summary.average_rating.toFixed(1)}
                </Text>
                <Text fontSize={12} color="$muted">
                  ({summary.total})
                </Text>
              </XStack>
            ) : null}
          </XStack>
        </YStack>
      </YStack>
      <ShopCardOverlay
        productId={product.id}
        quantity={quantity}
        max={max}
        adding={adding}
        comingSoon={comingSoon}
        outOfStock={outOfStock}
        labels={labels}
        notice={notice}
        onChange={change}
      />
    </YStack>
  );
}
