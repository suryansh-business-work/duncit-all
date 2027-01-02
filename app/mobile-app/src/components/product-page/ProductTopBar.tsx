import type { ComponentProps, ReactNode } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useGoBack } from '@/hooks/useGoBack';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { selectCartCount, useCartStore } from '@/stores/cart.store';
import { shareProduct } from '@/utils/share';
import { fireAndForget } from '@/utils/fire-and-forget';

interface RoundProps {
  testID: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  label: string;
  onPress: () => void;
  children?: ReactNode;
}

/** A round paper button that floats on the product photo. */
export function RoundButton({ testID, icon, label, onPress, children }: Readonly<RoundProps>) {
  const { color: ink } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={label}
      onPress={onPress}
      width={42}
      height={42}
      hitSlop={2}
      alignItems="center"
      justifyContent="center"
      borderRadius={999}
      backgroundColor="$surface"
      pressStyle={PRESS_STYLE.control}
    >
      <MaterialIcons name={icon} size={22} color={ink} />
      {children}
    </XStack>
  );
}

/** The round buttons floating on the product photo: back and, once the product
 * is known, share and the cart. RN twin of mWeb's ProductTopBar. */
export function ProductTopBar({ productId, name }: Readonly<{ productId: string; name?: string }>) {
  const { t } = useTranslation();
  const goBack = useGoBack();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const count = useCartStore(selectCartCount);
  return (
    <XStack
      position="absolute"
      top={insets.top + 12}
      left={14}
      right={14}
      gap={8}
      zIndex={2}
      pointerEvents="box-none"
    >
      <RoundButton
        testID="product-detail-close"
        icon="arrow-back"
        label={t('mweb.common.goBack')}
        onPress={goBack}
      />
      <YStack flex={1} pointerEvents="none" />
      {name === undefined ? null : (
        <>
          <RoundButton
            testID="product-detail-share"
            icon="ios-share"
            label={t('mweb.productDetailPage.share')}
            onPress={() => fireAndForget(shareProduct(productId, name))}
          />
          <RoundButton
            testID="product-detail-cart"
            icon="shopping-bag"
            label={t('mweb.shop.openCart', { vars: { count } })}
            onPress={() => navigation.navigate('Home', { screen: 'Cart' })}
          >
            {count > 0 ? (
              <YStack
                testID="product-detail-cart-count"
                position="absolute"
                top={0}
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
          </RoundButton>
        </>
      )}
    </XStack>
  );
}
