import { XStack, YStack, Text } from 'tamagui';
import type { CartControlLabels, CartControlNotice } from '@duncit/utils';

import { CartNoticeChip } from '@/components/cart/CartNoticeChip';
import { CartQuantityControl } from '@/components/cart/CartQuantityControl';
import { useTranslation } from '@/hooks/useTranslation';

/** The card photo's shape, shared with the layer that lies over it. */
export const PHOTO_RATIO = 4 / 5;
const SHADOW_OFFSET = { width: 0, height: 4 } as const;

interface ChipProps {
  testID: string;
  label: string;
  fill: string;
  ink: string;
}

/** The state of a product, on the photo's top-right corner. */
function PhotoChip({ testID, label, fill, ink }: Readonly<ChipProps>) {
  return (
    <XStack
      testID={testID}
      position="absolute"
      top={8}
      right={8}
      paddingHorizontal={8}
      paddingVertical={4}
      borderRadius={999}
      backgroundColor={fill}
    >
      <Text fontSize={11} fontWeight="700" color={ink}>
        {label}
      </Text>
    </XStack>
  );
}

interface Props {
  productId: string;
  quantity: number;
  max: number;
  adding: boolean;
  comingSoon: boolean;
  outOfStock: boolean;
  labels: CartControlLabels;
  notice: CartControlNotice | null;
  onChange: (next: number) => void;
}

/** Lies exactly over the photo without being inside the tappable area, so the
 * cart control never sits inside a button. Only the control takes taps; the
 * rest lets them through to the photo. */
export function ShopCardOverlay({
  productId,
  quantity,
  max,
  adding,
  comingSoon,
  outOfStock,
  labels,
  notice,
  onChange,
}: Readonly<Props>) {
  const { t } = useTranslation();
  // Nothing more goes in while it is view only or sold out; what is in can come out.
  const canAdd = !comingSoon && !outOfStock;
  return (
    <YStack
      position="absolute"
      top={0}
      left={0}
      right={0}
      aspectRatio={PHOTO_RATIO}
      pointerEvents="box-none"
    >
      {outOfStock ? (
        <PhotoChip
          testID={`shop-product-oos-${productId}`}
          label={t('mweb.shop.outOfStock')}
          fill="rgba(33,33,33,0.85)"
          ink="#ffffff"
        />
      ) : null}
      {comingSoon && !outOfStock ? (
        <PhotoChip
          testID={`shop-product-soon-${productId}`}
          label={t('mweb.shop.comingSoon')}
          fill="$surface"
          ink="$color"
        />
      ) : null}
      <CartNoticeChip notice={notice} labels={labels} testID={`shop-product-notice-${productId}`} />
      {canAdd || quantity > 0 ? (
        <YStack
          position="absolute"
          right={8}
          bottom={8}
          borderRadius={999}
          backgroundColor="$surface"
          shadowColor="#000000"
          shadowOpacity={0.18}
          shadowRadius={8}
          shadowOffset={SHADOW_OFFSET}
        >
          <CartQuantityControl
            plain
            quantity={quantity}
            max={canAdd ? max : quantity}
            labels={labels}
            busy={adding}
            onChange={onChange}
            testIdPrefix={`shop-product-cart-${productId}`}
            testIds={{ add: `shop-product-add-${productId}` }}
          />
        </YStack>
      ) : null}
    </YStack>
  );
}
