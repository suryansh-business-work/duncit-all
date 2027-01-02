import { Image } from 'expo-image';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { type Translate } from '@/i18n/fallback';
import { radii } from '@duncit/auth-tokens';
import {
  podProductBlurb,
  podProductImage,
  podProductStock,
  type PodPickerProduct,
} from '@duncit/utils';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  product: PodPickerProduct;
  selected: boolean;
  /** Already attached to the pod — shown, but not pickable again. */
  added: boolean;
  onSelect: (id: string) => void;
}

/** Card frame per selection state — one lookup instead of a ternary per prop. */
const selectedFrame = {
  borderWidth: 2,
  borderColor: '$primary',
  backgroundColor: '$primarySoft',
} as const;

const idleFrame = {
  borderWidth: 2,
  borderColor: '$cardBorder',
  backgroundColor: '$surface',
} as const;

/** Product thumbnail, or the placeholder icon when the product has no image. */
function ProductThumb({ image, muted }: Readonly<{ image: string | null; muted: string }>) {
  return (
    <YStack
      width={64}
      height={64}
      borderRadius={radii.xs}
      overflow="hidden"
      backgroundColor="$soft"
      alignItems="center"
      justifyContent="center"
    >
      {image ? (
        <Image
          source={{ uri: image }}
          style={{ width: '100%', height: '100%' }}
          contentFit="cover"
        />
      ) : (
        <MaterialIcons name="image-not-supported" size={20} color={muted} />
      )}
    </YStack>
  );
}

/** The stock line under the price: already added > out of stock > units left. */
function statusLabelFor(
  t: Translate,
  { added, outOfStock, stock }: Readonly<{ added: boolean; outOfStock: boolean; stock: number }>,
): string {
  if (added) return t('podProduct.alreadyAdded');
  if (outOfStock) return t('podProduct.outOfStock');
  return t('podProduct.unitsLeft', { vars: { count: stock } });
}

/** One product in the native picker list. The whole card is the select control,
 * so a host picks by tapping the name card. mWeb twin (ProductCard). */
export function ProductPickerCard({ product, selected, added, onSelect }: Readonly<Props>) {
  const { muted, primary } = useThemeColors();
  const { t } = useTranslation();
  const stock = podProductStock(product);
  const outOfStock = stock <= 0;
  const disabled = added || outOfStock;
  const image = podProductImage(product);
  const blurb = podProductBlurb(product);
  const statusLabel = statusLabelFor(t, { added, outOfStock, stock });
  const frame = selected ? selectedFrame : idleFrame;
  const handlePress = disabled ? undefined : () => onSelect(product.id);

  return (
    <XStack
      testID={`product-card-${product.id}`}
      tabIndex={0}
      role="checkbox"
      aria-label={product.product_name}
      aria-checked={selected}
      aria-disabled={disabled}
      onPress={handlePress}
      gap={12}
      padding={12}
      borderRadius={24}
      {...frame}
      opacity={disabled ? 0.55 : 1}
      pressStyle={PRESS_STYLE.control}
    >
      <ProductThumb image={image} muted={muted} />

      <YStack flex={1} gap={2}>
        <Text fontSize={15} fontWeight="600" color="$color" numberOfLines={2}>
          {product.product_name}
        </Text>
        {product.brand_name ? (
          <Text fontSize={12} color="$muted" numberOfLines={1}>
            {product.brand_name}
          </Text>
        ) : null}
        {blurb ? (
          <Text fontSize={12} color="$muted" numberOfLines={2}>
            {blurb}
          </Text>
        ) : null}
        <XStack alignItems="center" justifyContent="space-between" gap={8} marginTop={2}>
          <Text fontSize={14} fontWeight="700" color="$accent">
            {t('podProduct.perUnit', { vars: { cost: `₹${product.unit_cost}` } })}
          </Text>
          <Text fontSize={12} color="$muted">
            {statusLabel}
          </Text>
        </XStack>
      </YStack>

      {selected ? <MaterialIcons name="check-circle" size={20} color={primary} /> : null}
    </XStack>
  );
}
