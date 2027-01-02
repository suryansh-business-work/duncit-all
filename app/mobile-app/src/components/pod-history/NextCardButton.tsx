import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  testID: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  label: string;
  onPress: () => void;
  /** The brand fill, and the room that is left. */
  primary?: boolean;
}

/** The two 48px pills under the next pod. */
export function NextCardButton({ testID, icon, label, onPress, primary = false }: Readonly<Props>) {
  const { color, onPrimary } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={label}
      onPress={onPress}
      flex={primary ? 1 : undefined}
      alignItems="center"
      justifyContent="center"
      gap={spacing.sm}
      height={48}
      paddingHorizontal={spacing.lg}
      borderRadius={radii.pill}
      backgroundColor={primary ? '$primary' : '$soft'}
      pressStyle={PRESS_STYLE.control}
    >
      <MaterialIcons name={icon} size={20} color={primary ? onPrimary : color} />
      <Text fontSize={15} fontWeight="700" color={primary ? '$onPrimary' : '$color'}>
        {label}
      </Text>
    </XStack>
  );
}
