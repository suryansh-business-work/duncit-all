import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { useThemeColors } from '@/hooks/useThemeColors';

/** A paired device's top row: the one venue it serves, where an owner has the venue picker. */
export function DeviceVenueTitle({ name }: Readonly<{ name: string }>) {
  const { accent } = useThemeColors();
  return (
    <XStack testID="device-venue-title" flex={1} alignItems="center" gap={spacing.sm}>
      <YStack
        width={32}
        height={32}
        borderRadius={999}
        backgroundColor="$soft"
        alignItems="center"
        justifyContent="center"
      >
        <MaterialIcons name="storefront" size={18} color={accent} />
      </YStack>
      <Text flex={1} fontSize={17} fontWeight="700" color="$color" numberOfLines={1}>
        {name}
      </Text>
    </XStack>
  );
}
