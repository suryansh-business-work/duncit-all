import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';

export type OrderingIcon = ComponentProps<typeof MaterialIcons>['name'];

/** The round tile an ordering reason's icon sits on. mWeb twin: OrderingIconDisc. */
export function OrderingIconDisc({ name }: Readonly<{ name: OrderingIcon }>) {
  const { accent } = useThemeColors();
  return (
    <YStack
      width={44}
      height={44}
      borderRadius={22}
      backgroundColor="$soft"
      alignItems="center"
      justifyContent="center"
    >
      <MaterialIcons name={name} size={22} color={accent} />
    </YStack>
  );
}
