import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';

/** A quiet accent link inside a row. */
export function RowLink({
  testID,
  label,
  icon,
  onPress,
  expanded,
}: Readonly<{
  testID: string;
  label: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  onPress: () => void;
  expanded?: boolean;
}>) {
  const { accent } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-expanded={expanded}
      hitSlop={8}
      onPress={onPress}
      alignItems="center"
      gap={4}
      height={32}
      pressStyle={PRESS_STYLE.row}
    >
      <Text fontSize={14} fontWeight="600" color="$accent">
        {label}
      </Text>
      <MaterialIcons name={icon} size={16} color={accent} />
    </XStack>
  );
}
