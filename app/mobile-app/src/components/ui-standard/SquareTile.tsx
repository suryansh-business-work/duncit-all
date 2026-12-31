import type { ReactNode } from 'react';
import { Text, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { UI_SIZE } from './tokens';

interface Props {
  testID: string;
  label: string;
  /** The glyph on the tile; the caller tints it ($onPrimary when selected, else $accent). */
  icon: ReactNode;
  selected: boolean;
  onPress: () => void;
}

/**
 * The standard's tile for a rail of choices (Home's categories): the icon on a
 * rounded square, its one-line label under it; selected = the accent fill. A
 * toggle button for screen readers. mWeb twin: ui-standard/SquareTile.
 */
export function SquareTile({ testID, label, icon, selected, onPress }: Readonly<Props>) {
  return (
    <YStack
      testID={testID}
      role="button"
      aria-label={label}
      aria-pressed={selected}
      accessibilityState={{ selected }}
      tabIndex={0}
      onPress={onPress}
      minWidth={UI_SIZE.tile}
      maxWidth={UI_SIZE.tile + 24}
      alignItems="center"
      gap={8}
      pressStyle={PRESS_STYLE.control}
    >
      <YStack
        width={UI_SIZE.tile}
        height={UI_SIZE.tile}
        borderRadius={24}
        overflow="hidden"
        alignItems="center"
        justifyContent="center"
        backgroundColor={selected ? '$primary' : '$surface'}
      >
        {icon}
      </YStack>
      <Text
        fontSize={12}
        lineHeight={16}
        fontWeight={selected ? '700' : '500'}
        color="$color"
        numberOfLines={1}
      >
        {label}
      </Text>
    </YStack>
  );
}
