import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { PRESS_STYLE } from '@duncit/buttons-native';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

export function ActionButton({
  testID,
  icon,
  label,
  onPress,
  variant = 'outlined',
  disabled = false,
  onDisabledPress,
}: Readonly<{
  testID: string;
  /** A text action has none. */
  icon?: IconName;
  label: string;
  onPress: () => void;
  variant?: 'contained' | 'outlined' | 'text';
  disabled?: boolean;
  /** Runs instead of onPress while disabled — a dead control that says why it
   * is dead beats one that swallows the tap in silence. */
  onDisabledPress?: () => void;
}>) {
  const { onPrimary, color, primary } = useThemeColors();
  const contained = variant === 'contained';
  const text = variant === 'text';
  const tint = contained ? onPrimary : color;

  return (
    <XStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-disabled={disabled}
      onPress={() => {
        if (disabled) onDisabledPress?.();
        else onPress();
      }}
      alignItems="center"
      justifyContent="center"
      gap={8}
      height={text ? 44 : 42}
      paddingHorizontal={text ? 0 : 14}
      borderRadius={999}
      borderWidth={variant === 'outlined' ? 1 : 0}
      borderColor="$borderColor"
      backgroundColor={contained ? '$primary' : 'transparent'}
      opacity={disabled ? 0.5 : 1}
      pressStyle={PRESS_STYLE.control}
    >
      {icon ? (
        <MaterialIcons name={icon} size={16} color={contained ? onPrimary : primary} />
      ) : null}
      <Text
        fontSize={text ? 14 : 13}
        fontWeight={text ? '700' : '600'}
        color={text ? '$accent' : tint}
      >
        {label}
      </Text>
    </XStack>
  );
}
