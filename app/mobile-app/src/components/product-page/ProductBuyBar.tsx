import { useEffect, useState } from 'react';
import { Vibration } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text, XStack, YStack } from 'tamagui';
import { dock, spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { ProductQuantityBar } from '@/components/details/ProductQuantityBar';
import { DuncitButton } from '@/components/DuncitButton';
import { FLOATING_SURFACE } from '@/components/FloatingBar';
import { QuantityStepper } from '@/components/product-page/QuantityStepper';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { formatRupees } from '@/utils/product-specs';

/** How long "Item added" stays up — the same as mWeb's snackbar. */
const NOTICE_MS = 3000;

interface Props {
  /** The product, for the cart control's spoken names. */
  name: string;
  price: number;
  /** What the cart already holds of this line. */
  inCart: number;
  /** The most the line may hold: its stock. */
  maxQuantity: number;
  /** View only until ordering opens. */
  comingSoon: boolean;
  /** The line's new quantity in the cart. */
  onUpdate: (quantity: number) => void;
}

/** The product page's bottom bar: how many, then one button that adds them. RN
 * twin of mWeb's ProductBuyBar; the "Item added" line stands in for mWeb's
 * snackbar, which the app has no twin of. What the cart already holds is
 * changed or removed on the line above. */
export function ProductBuyBar({
  name,
  price,
  inCart,
  maxQuantity,
  comingSoon,
  onUpdate,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [picked, setPicked] = useState(1);
  // Counts the adds, so a second one restarts the notice's clock.
  const [added, setAdded] = useState(0);
  const left = Math.max(0, maxQuantity - inCart);
  const quantity = Math.min(picked, Math.max(1, left));
  const goToCart = () => navigation.navigate('Home', { screen: 'Cart' });

  useEffect(() => {
    if (!added) return undefined;
    const timer = setTimeout(() => setAdded(0), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [added]);

  let label = t('mweb.productDetailPage.addToCart', {
    vars: { price: formatRupees(price * quantity) },
  });
  if (left === 0)
    label = inCart > 0 ? t('mweb.productDetailPage.goToCart') : t('mweb.shop.outOfStock');
  if (comingSoon) label = t('mweb.shop.comingSoon');
  const canAdd = !comingSoon && left > 0;
  const press = () => {
    if (!canAdd) {
      goToCart();
      return;
    }
    Vibration.vibrate(8);
    onUpdate(inCart + quantity);
    setPicked(1);
    setAdded((count) => count + 1);
  };

  return (
    <SafeAreaView edges={['bottom']}>
      <YStack
        testID="product-buy-bar"
        gap={8}
        marginHorizontal={dock.inset}
        marginBottom={dock.gap}
        padding={spacing.md}
        {...FLOATING_SURFACE}
      >
        {inCart > 0 ? (
          <ProductQuantityBar
            name={name}
            quantity={inCart}
            // View only: what is in the cart can come down, never go up.
            maxQuantity={comingSoon ? inCart : maxQuantity}
            onUpdate={onUpdate}
          />
        ) : null}
        {added ? (
          <XStack
            testID="product-added-notice"
            aria-live="polite"
            alignItems="center"
            justifyContent="space-between"
            gap={12}
          >
            <Text fontSize={13} fontWeight="700" color="$color">
              {t('mweb.cartControl.added')}
            </Text>
            <XStack
              testID="product-added-go"
              role="button"
              tabIndex={0}
              aria-label={t('mweb.productDetailPage.goToCart')}
              onPress={goToCart}
              minHeight={32}
              hitSlop={6}
              alignItems="center"
              pressStyle={PRESS_STYLE.inline}
            >
              <Text fontSize={13} fontWeight="700" color="$primary">
                {t('mweb.productDetailPage.goToCart')}
              </Text>
            </XStack>
          </XStack>
        ) : null}
        <XStack alignItems="center" gap={12}>
          <QuantityStepper
            quantity={quantity}
            canLess={canAdd && quantity > 1}
            canMore={canAdd && quantity < left}
            onChange={setPicked}
          />
          <YStack flex={1}>
            <DuncitButton
              testID="product-add-to-cart"
              size="lg"
              radius={14}
              fullWidth
              disabled={comingSoon || (left === 0 && inCart === 0)}
              label={label}
              onPress={press}
            />
          </YStack>
        </XStack>
      </YStack>
    </SafeAreaView>
  );
}
