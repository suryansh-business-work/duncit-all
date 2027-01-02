import type { ComponentProps, ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  testID: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  label: string;
  value: string;
  /** A second, quieter line under the value (the venue's address). */
  detail?: string;
  /** Drawn before the value (the online dot). */
  lead?: ReactNode;
}

/** One fact about the venue or this device: an icon, a small label, then the value in large type. */
export function FactRow({ testID, icon, label, value, detail, lead }: Readonly<Props>) {
  const { accent } = useThemeColors();
  return (
    <XStack testID={testID} gap={spacing.md} alignItems="center" paddingVertical={spacing.sm}>
      <MaterialIcons name={icon} size={24} color={accent} />
      <YStack flex={1} gap={2}>
        <Text fontSize={13} color="$muted">
          {label}
        </Text>
        <XStack gap={8} alignItems="center">
          {lead}
          <Text testID={`${testID}-value`} fontSize={18} fontWeight="600" color="$color">
            {value}
          </Text>
        </XStack>
        {detail ? (
          <Text fontSize={14} color="$muted">
            {detail}
          </Text>
        ) : null}
      </YStack>
    </XStack>
  );
}
