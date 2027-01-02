import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { SwipeToDelete } from '@/animations/SwipeToDelete';
import { AppImage } from '@/components/AppImage';
import { CartLineStepper } from '@/components/cart/CartLineStepper';
import { FreeDeliveryBadge } from '@/components/cart/FreeDeliveryBadge';
import { SurfaceCard } from '@/components/SurfaceCard';
import { lineQualifiesFreeDelivery } from '@/services/cart';
import { cartLineKey, type CartLine } from '@/stores/cart.store';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { radii, spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  podId: string;
  podTitle: string;
  lines: CartLine[];
  onSetQuantity: (line: CartLine, quantity: number) => void;
  onRemove: (line: CartLine) => void;
  onMoveToWishlist: (line: CartLine) => void;
}

interface LineProps extends Omit<Props, 'podId' | 'podTitle' | 'lines'> {
  line: CartLine;
  /** Rows after the first carry the hairline divider above them. */
  divided: boolean;
}

const THUMB_STYLE = { width: '100%', height: '100%' } as const;

interface IconActionProps {
  testID: string;
  label: string;
  icon: 'favorite-border' | 'delete-outline';
  onPress: () => void;
}

/** A bare round icon button on the line's control row. */
function IconAction({ testID, label, icon, onPress }: Readonly<IconActionProps>) {
  const { color } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={label}
      hitSlop={4}
      onPress={onPress}
      width={40}
      height={40}
      alignItems="center"
      justifyContent="center"
      borderRadius={999}
      pressStyle={PRESS_STYLE.control}
    >
      <MaterialIcons name={icon} size={20} color={color} />
    </XStack>
  );
}

/** One cart line: 64px thumb, name, unit price (+ free-delivery pill) and the
 * line total, over the stepper with the wishlist and remove icons. */
function CartLineRow({
  line,
  divided,
  onSetQuantity,
  onRemove,
  onMoveToWishlist,
}: Readonly<LineProps>) {
  const { t } = useTranslation();
  return (
    <YStack
      gap={spacing.sm}
      paddingVertical={12}
      borderTopWidth={divided ? 1 : 0}
      borderColor="$borderColor"
    >
      <XStack gap={12} alignItems="center">
        <YStack
          width={64}
          height={64}
          borderRadius={radii.xs}
          overflow="hidden"
          backgroundColor="$soft"
        >
          {line.image_url ? (
            <AppImage source={{ uri: line.image_url }} style={THUMB_STYLE} resizeMode="cover" />
          ) : null}
        </YStack>
        <YStack flex={1} minWidth={0} gap={4}>
          <Text fontSize={14} fontWeight="600" color="$color" numberOfLines={2} lineHeight={18}>
            {line.product_name}
            {line.variant_label ? ` — ${line.variant_label}` : ''}
          </Text>
          <XStack gap={8} alignItems="center" flexWrap="wrap">
            <Text fontSize={12} color="$muted">
              {t('mweb.cart.unitEach', { vars: { price: `₹${line.unit_cost}` } })}
            </Text>
            {lineQualifiesFreeDelivery(line) ? (
              <FreeDeliveryBadge testID={`cart-free-delivery-${cartLineKey(line)}`} />
            ) : null}
          </XStack>
        </YStack>
        <Text
          testID={`cart-line-total-${cartLineKey(line)}`}
          fontSize={14}
          fontWeight="700"
          color="$color"
        >
          ₹{line.unit_cost * line.quantity}
        </Text>
      </XStack>
      <XStack gap={spacing.sm} alignItems="center" justifyContent="space-between">
        <CartLineStepper line={line} onSetQuantity={onSetQuantity} />
        <XStack gap={spacing.sm}>
          <IconAction
            testID={`cart-move-wishlist-${cartLineKey(line)}`}
            label={t('mweb.cart.moveToWishlistItem', { vars: { name: line.product_name } })}
            icon="favorite-border"
            onPress={() => onMoveToWishlist(line)}
          />
          <IconAction
            testID={`cart-remove-${cartLineKey(line)}`}
            label={t('mweb.cart.removeItem', { vars: { name: line.product_name } })}
            icon="delete-outline"
            onPress={() => onRemove(line)}
          />
        </XStack>
      </XStack>
    </YStack>
  );
}

/** One pod's cart lines as rows inside one card, plus the group's products
 * total. Checkout is cart-wide (one payment) from the cart screen's single CTA.
 * RN twin of mWeb's CartPodGroup. */
export function CartPodGroup({
  podId,
  podTitle,
  lines,
  onSetQuantity,
  onRemove,
  onMoveToWishlist,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const total = lines.reduce((sum, line) => sum + line.unit_cost * line.quantity, 0);
  return (
    <SurfaceCard testID={`cart-pod-${podId}`} paddingBottom={12}>
      <Text fontSize={15} fontWeight="600" color="$color" numberOfLines={1}>
        {podTitle}
      </Text>
      {lines.map((line, lineIndex) => (
        <SwipeToDelete
          key={cartLineKey(line)}
          testID={`cart-swipe-${cartLineKey(line)}`}
          onDelete={() => onRemove(line)}
        >
          <CartLineRow
            line={line}
            divided={lineIndex > 0}
            onSetQuantity={onSetQuantity}
            onRemove={onRemove}
            onMoveToWishlist={onMoveToWishlist}
          />
        </SwipeToDelete>
      ))}
      <XStack
        justifyContent="space-between"
        alignItems="center"
        paddingTop={12}
        borderTopWidth={1}
        borderColor="$borderColor"
      >
        <Text fontSize={13} color="$muted">
          {t('mweb.cart.productsTotal')}
        </Text>
        <Text fontSize={15} fontWeight="600" color="$color">
          ₹{total}
        </Text>
      </XStack>
    </SurfaceCard>
  );
}
