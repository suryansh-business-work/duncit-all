import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { IconDisc } from '@/studio/components/IconDisc';

interface Props {
  icon: ComponentProps<typeof MaterialIcons>['name'];
  label: string;
  onPress: () => void;
  testID: string;
  danger?: boolean;
  /** A hairline above the row, for every row of a list after its first. */
  divided?: boolean;
}

/** One big row in a list of actions. */
export function ActionRow({
  icon,
  label,
  onPress,
  testID,
  danger = false,
  divided = false,
}: Readonly<Props>) {
  const { muted } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      aria-label={label}
      tabIndex={0}
      onPress={onPress}
      pressStyle={PRESS_STYLE.row}
      minHeight={56}
      alignItems="center"
      gap={12}
      paddingHorizontal={4}
      borderTopWidth={divided ? 1 : 0}
      borderTopColor="$cardBorder"
    >
      <IconDisc name={icon} />
      <Text flex={1} fontSize={16} fontWeight="600" color={danger ? '$danger' : '$color'}>
        {label}
      </Text>
      <MaterialIcons name="chevron-right" size={22} color={muted} />
    </XStack>
  );
}
