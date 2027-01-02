import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { PodOrderingInfo } from '@/components/pod-ordering/PodOrderingInfo';
import { DeliveryAddressBar } from '@/components/shop/DeliveryAddressBar';
import { useGoBack } from '@/hooks/useGoBack';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { selectCartCount, useCartStore } from '@/stores/cart.store';

/** The Pod Shop's own top bar: back, the title over the delivery place, the
 * buyer's orders and the cart with its count. RN twin of mWeb's ShopHeader. */
export function ShopHeader({
  onPincodeChange,
}: Readonly<{ onPincodeChange?: (pincode: string) => void }>) {
  const { t } = useTranslation();
  const goBack = useGoBack();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { color: ink } = useThemeColors();
  const count = useCartStore(selectCartCount);
  return (
    <XStack
      testID="shop-header"
      alignItems="center"
      gap={8}
      minHeight={72}
      paddingTop={10}
      paddingBottom={6}
      paddingHorizontal={10}
    >
      <XStack
        testID="shop-screen-back"
        role="button"
        tabIndex={0}
        aria-label={t('mweb.common.goBack')}
        onPress={goBack}
        width={44}
        height={44}
        alignItems="center"
        justifyContent="center"
        borderRadius={999}
        pressStyle={PRESS_STYLE.control}
      >
        <MaterialIcons name="arrow-back" size={24} color={ink} />
      </XStack>
      <YStack flex={1} minWidth={0}>
        <XStack alignItems="center" gap={4}>
          <Text
            testID="shop-screen-title"
            role="heading"
            flexShrink={1}
            fontSize={20}
            fontWeight="700"
            color="$color"
            numberOfLines={1}
          >
            {t('mweb.shop.title')}
          </Text>
          <PodOrderingInfo list="shop" />
        </XStack>
        <DeliveryAddressBar onPincodeChange={onPincodeChange} />
      </YStack>
      <XStack
        testID="shop-header-orders"
        role="button"
        tabIndex={0}
        aria-label={t('mweb.podShopOrders.myOrders')}
        onPress={() => navigation.navigate('OrdersHistory')}
        width={44}
        height={44}
        alignItems="center"
        justifyContent="center"
        borderRadius={999}
        pressStyle={PRESS_STYLE.control}
      >
        <MaterialIcons name="receipt-long" size={24} color={ink} />
      </XStack>
      <XStack
        testID="shop-header-cart"
        role="button"
        tabIndex={0}
        aria-label={t('mweb.shop.openCart', { vars: { count } })}
        onPress={() => navigation.navigate('Home', { screen: 'Cart' })}
        width={44}
        height={44}
        alignItems="center"
        justifyContent="center"
        borderRadius={999}
        pressStyle={PRESS_STYLE.control}
      >
        <MaterialIcons name="shopping-bag" size={24} color={ink} />
        {count > 0 ? (
          <YStack
            testID="shop-header-cart-count"
            position="absolute"
            top={2}
            right={0}
            minWidth={18}
            height={18}
            paddingHorizontal={4}
            alignItems="center"
            justifyContent="center"
            borderRadius={999}
            backgroundColor="$primary"
          >
            <Text fontSize={11} fontWeight="700" color="$onPrimary">
              {count}
            </Text>
          </YStack>
        ) : null}
      </XStack>
    </XStack>
  );
}
