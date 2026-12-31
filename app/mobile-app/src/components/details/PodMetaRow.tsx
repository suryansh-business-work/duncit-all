import type { ComponentProps, ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { XStack, YStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

/**
 * One fact about a pod — when, where, what kind — as an icon beside its
 * text. The icon names the fact, so the row needs no caption.
 * mWeb twin: components/pod-details/PodMetaRow.
 */
export function PodMetaRow({
  icon,
  children,
  testID,
}: Readonly<{ icon: IconName; children: ReactNode; testID?: string }>) {
  const { accent } = useThemeColors();
  return (
    <XStack testID={testID} alignItems="flex-start" gap={16}>
      <YStack width={48} height={24} alignItems="center" justifyContent="center">
        <MaterialIcons name={icon} size={24} color={accent} />
      </YStack>
      <YStack flex={1} minWidth={0} gap={8}>
        {children}
      </YStack>
    </XStack>
  );
}
