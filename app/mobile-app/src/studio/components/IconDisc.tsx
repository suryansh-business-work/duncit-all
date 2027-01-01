import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';

/** A studio row's glyph on its soft round ground. mWeb twin: studio/IconDisc. */
export function IconDisc({
  name,
  size = 40,
}: Readonly<{ name: ComponentProps<typeof MaterialIcons>['name']; size?: number }>) {
  const { accent } = useThemeColors();
  return (
    <YStack
      width={size}
      height={size}
      borderRadius={999}
      backgroundColor="$soft"
      alignItems="center"
      justifyContent="center"
    >
      <MaterialIcons name={name} size={size / 2} color={accent} aria-hidden />
    </YStack>
  );
}
