import type { ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';

import { PosFooter, PosScroll } from './PosPage';

/** From this width (a tablet either way up) the menu and the bill sit side by side. */
export const TWO_PANE_WIDTH = 768;

interface Props {
  menu: ReactNode;
  cart: ReactNode;
  /** Nothing is on the bill yet. */
  empty: boolean;
  /** The next step, pinned under the bill. */
  footer: ReactNode;
}

/** Ringing up: one column on a phone; on a tablet the menu on the left and the bill always in view on the right. */
export function RingUpLayout({ menu, cart, empty, footer }: Readonly<Props>) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  if (width < TWO_PANE_WIDTH) {
    return (
      <>
        <PosScroll>
          {menu}
          {cart}
        </PosScroll>
        <PosFooter>{footer}</PosFooter>
      </>
    );
  }
  return (
    <XStack flex={1} testID="pos-two-pane">
      <YStack flex={3}>
        <PosScroll>{menu}</PosScroll>
      </YStack>
      <YStack flex={2} borderLeftWidth={1} borderColor="$cardBorder">
        <PosScroll>
          {empty ? (
            <Text testID="pos-cart-empty" fontSize={15} color="$muted">
              {t('venueSmartPos.order.tapDish')}
            </Text>
          ) : (
            cart
          )}
        </PosScroll>
        <PosFooter>{footer}</PosFooter>
      </YStack>
    </XStack>
  );
}
