import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';

/** A studio row's glyph on its soft round ground. mWeb twin: studio/IconDisc. */
export function IconDisc({
  name,
}: Readonly<{ name: ComponentProps<typeof MaterialIcons>['name'] }>) {
  const { accent } = useThemeColors();
  return (
    <YStack
      width={40}
      height={40}
      borderRadius={999}
      backgroundColor="$soft"
      alignItems="center"
      justifyContent="center"
    >
      <MaterialIcons name={name} size={20} color={accent} aria-hidden />
    </YStack>
  );
}
