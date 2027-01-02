import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { isLowStock } from '@duncit/forms/schemas';
import { formatINR } from '@duncit/utils';

import { AppImage } from '@/components/AppImage';
import { DeletionChip } from '@/components/brand-studio/DeletionChip';
import type { DeletionRequestRow } from '@/hooks/useBrandDeletionRequests';
import type { BrandProduct } from '@/hooks/useBrandProducts';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { ListingStateChip } from './ListingStateChip';
import { QuantityEditor } from './QuantityEditor';

const THUMB = 44;

interface Props {
  product: BrandProduct;
  request: DeletionRequestRow | null;
  busy: boolean;
  onOpen: () => void;
  onMenu: () => void;
  onSaveQuantity: (quantity: number) => void;
}

/** One listing: picture and name (press to open it), where it stands, its price and its stock. */
export function ProductRow({
  product,
  request,
  busy,
  onOpen,
  onMenu,
  onSaveQuantity,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const name = product.product_name;
  const image = product.image_url || product.images[0];
  return (
    <YStack
      gap={10}
      paddingHorizontal={16}
      paddingVertical={14}
      testID={`product-row-${product.id}`}
    >
      <XStack alignItems="center" gap={10}>
        <XStack
          flex={1}
          minWidth={0}
          alignItems="center"
          gap={12}
          role="button"
          aria-label={name}
          tabIndex={0}
          onPress={onOpen}
          pressStyle={PRESS_STYLE.row}
          testID={`product-open-${product.id}`}
        >
          <YStack
            width={THUMB}
            height={THUMB}
            borderRadius={radii.xs}
            overflow="hidden"
            backgroundColor="$soft"
            alignItems="center"
            justifyContent="center"
          >
            {image ? (
              <AppImage source={{ uri: image }} style={{ width: THUMB, height: THUMB }} />
            ) : (
              <MaterialIcons name="inventory-2" size={20} color={muted} />
            )}
          </YStack>
          <YStack flex={1} minWidth={0} gap={2}>
            <Text fontSize={15} fontWeight="700" color="$color" numberOfLines={2}>
              {name}
            </Text>
            <Text fontSize={12} color="$muted" numberOfLines={1}>
              {t('partners.listProductsPage.imagesAndSize', {
                vars: {
                  count: product.images.length,
                  size: product.size_label || t('partners.listProductsPage.noSize'),
                },
              })}
            </Text>
          </YStack>
        </XStack>
        <XStack
          role="button"
          aria-label={`${t('partners.listProductsPage.productActions')}, ${name}`}
          tabIndex={0}
          padding={11}
          onPress={onMenu}
          pressStyle={PRESS_STYLE.row}
          testID={`product-menu-${product.id}`}
        >
          <MaterialIcons name="more-vert" size={22} color={muted} />
        </XStack>
      </XStack>
      <XStack gap={8} flexWrap="wrap" alignItems="center">
        <ListingStateChip product={product} />
        <DeletionChip request={request} />
        <Text marginLeft="auto" fontSize={14} fontWeight="700" color="$color">
          {formatINR(product.unit_cost)}
        </Text>
      </XStack>
      <QuantityEditor
        key={product.inventory_count}
        product={product}
        disabled={busy}
        onSave={onSaveQuantity}
      />
      {isLowStock(product) ? (
        <Text
          fontSize={12}
          fontWeight="700"
          color="$warning"
          testID={`product-low-stock-${product.id}`}
        >
          {t('partners.listProductsPage.lowStock')}
        </Text>
      ) : null}
    </YStack>
  );
}
