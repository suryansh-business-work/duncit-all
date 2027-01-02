import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { deliveryAddressLine } from '@duncit/utils';
import { PRESS_STYLE } from '@duncit/buttons-native';

import type { UserAddress } from '@/hooks/useDeliveryAddress';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  address: UserAddress;
  checked: boolean;
  onPress: () => void;
  testID: string;
}

/** One saved address as a radio card: its label (+ default tag) over its line.
 * mWeb twin: checkout-page/AddressOption. */
export function AddressRadio({ address, checked, onPress, testID }: Readonly<Props>) {
  const { muted, primary } = useThemeColors();
  const { t } = useTranslation();
  const label = address.is_default
    ? `${address.label} ${t('mweb.checkout.addressDefault')}`
    : address.label;
  return (
    <XStack
      testID={testID}
      role="radio"
      aria-checked={checked}
      tabIndex={0}
      aria-label={address.label}
      onPress={onPress}
      alignItems="center"
      gap={10}
      padding={12}
      borderRadius={14}
      borderWidth={1}
      borderColor={checked ? primary : '$borderColor'}
      backgroundColor={checked ? '$soft' : '$surface'}
      pressStyle={PRESS_STYLE.control}
    >
      <MaterialIcons
        name={checked ? 'radio-button-checked' : 'radio-button-unchecked'}
        size={18}
        color={checked ? primary : muted}
      />
      <YStack flex={1} gap={2}>
        <Text fontSize={13} fontWeight="700" color="$color" numberOfLines={1}>
          {label}
        </Text>
        <Text testID={`${testID}-line`} fontSize={12} color="$muted" numberOfLines={2}>
          {deliveryAddressLine(address)}
        </Text>
      </YStack>
    </XStack>
  );
}
