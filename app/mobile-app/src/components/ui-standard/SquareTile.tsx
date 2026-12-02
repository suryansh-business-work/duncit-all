import type { ReactNode } from 'react';
import { Text, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { UI_RADIUS, UI_SIZE } from './tokens';

interface Props {
  testID: string;
  label: string;
  /** The glyph above the label; the caller tints it ($onPrimary when selected, else $color). */
  icon: ReactNode;
  selected: boolean;
  onPress: () => void;
}

/**
 * The standard's square tile for a rail of choices (Home's categories): the
 * icon above a one-line label; selected = the accent fill. A toggle button for
 * screen readers. mWeb twin: the Home `.vibe` tile.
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
      minWidth={UI_SIZE.tileWidth}
      height={UI_SIZE.tileHeight}
      paddingHorizontal={8}
      gap={6}
      alignItems="center"
      justifyContent="center"
      borderRadius={UI_RADIUS.tile}
      borderWidth={1}
      borderColor={selected ? '$primary' : '$cardBorder'}
      backgroundColor={selected ? '$primary' : '$surface'}
      pressStyle={PRESS_STYLE.control}
    >
      {icon}
      <Text
        fontSize={12}
        fontWeight="600"
        color={selected ? '$onPrimary' : '$color'}
        numberOfLines={1}
      >
        {label}
      </Text>
    </YStack>
  );
}
