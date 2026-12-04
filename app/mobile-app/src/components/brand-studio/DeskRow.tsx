import type { ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  testID: string;
  /** What a screen reader says the row opens. */
  label: string;
  onOpen: () => void;
  title: string;
  /** The status chip beside the title. */
  chip: ReactNode;
  /** The lines under the title. */
  children: ReactNode;
  /** What sits before the chevron (the amount), if anything. */
  trailing?: ReactNode;
}

/**
 * One row of a Studio desk list (orders, returns, deletion refunds): title and
 * status chip, the row's lines, then the chevron. Pressing it opens the row.
 */
export function DeskRow({
  testID,
  label,
  onOpen,
  title,
  chip,
  children,
  trailing,
}: Readonly<Props>) {
  const { muted } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="button"
      aria-label={label}
      tabIndex={0}
      onPress={onOpen}
      pressStyle={PRESS_STYLE.row}
      alignItems="center"
      gap={10}
      paddingHorizontal={16}
      paddingVertical={12}
      minHeight={48}
    >
      <YStack flex={1} minWidth={0} gap={4}>
        <XStack alignItems="center" gap={8} flexWrap="wrap">
          <Text fontSize={15} fontWeight="700" color="$color">
            {title}
          </Text>
          {chip}
        </XStack>
        {children}
      </YStack>
      {trailing}
      <MaterialIcons name="chevron-right" size={20} color={muted} />
    </XStack>
  );
}
