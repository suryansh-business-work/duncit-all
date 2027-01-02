import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  testID: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  label: string;
  onPress: () => void;
  /** What a screen reader says when the short word alone is not enough. */
  ariaLabel?: string;
  disabled?: boolean;
}

/** One square shortcut under a booking. mWeb twin: ActionTile. */
export function ActionTile({
  testID,
  icon,
  label,
  onPress,
  ariaLabel,
  disabled = false,
}: Readonly<Props>) {
  const { primary } = useThemeColors();
  return (
    <YStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={ariaLabel ?? label}
      aria-disabled={disabled}
      onPress={() => {
        if (!disabled) onPress();
      }}
      alignItems="center"
      gap={spacing.sm}
      opacity={disabled ? 0.45 : 1}
      pressStyle={PRESS_STYLE.control}
    >
      <YStack
        width={56}
        height={56}
        borderRadius={20}
        backgroundColor="$surface"
        alignItems="center"
        justifyContent="center"
      >
        <MaterialIcons name={icon} size={22} color={primary} />
      </YStack>
      <Text fontSize={13} fontWeight="600" color="$color" textAlign="center">
        {label}
      </Text>
    </YStack>
  );
}
