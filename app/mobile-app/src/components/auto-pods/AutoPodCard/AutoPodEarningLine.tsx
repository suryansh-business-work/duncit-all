import type { ReactNode } from 'react';
import { Text, XStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';

/** "You could earn …" with the calculator beside it. */
export function AutoPodEarningLine({
  text,
  testID,
  action,
}: Readonly<{ text: string; testID: string; action?: ReactNode }>) {
  const { success } = useThemeColors();
  return (
    <XStack alignItems="center" justifyContent="space-between" gap={8}>
      <Text testID={testID} flex={1} fontSize={14} fontWeight="700" color={success}>
        {text}
      </Text>
      {action}
    </XStack>
  );
}
