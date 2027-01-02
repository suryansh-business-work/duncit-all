import type { ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

interface Props {
  testID: string;
  label: string;
  value: string;
  /** A second, quieter line under the value (the venue's address). */
  detail?: string;
  /** Drawn before the value (the online dot). */
  lead?: ReactNode;
  /** A rule above the row: every row of a list but its first. */
  divided?: boolean;
}

/** One fact about the venue or this device: its name on the left, the value on the right. */
export function FactRow({ testID, label, value, detail, lead, divided }: Readonly<Props>) {
  return (
    <XStack
      testID={testID}
      gap={spacing.md}
      paddingVertical={spacing.md}
      borderTopWidth={divided ? 1 : 0}
      borderTopColor="$borderColor"
    >
      <Text fontSize={15} color="$muted">
        {label}
      </Text>
      <YStack flex={1} gap={spacing.xs} alignItems="flex-end">
        <XStack gap={spacing.sm} alignItems="center">
          {lead}
          <Text
            testID={`${testID}-value`}
            flexShrink={1}
            textAlign="right"
            fontSize={16}
            fontWeight="700"
            color="$color"
          >
            {value}
          </Text>
        </XStack>
        {detail ? (
          <Text fontSize={14} color="$muted" textAlign="right">
            {detail}
          </Text>
        ) : null}
      </YStack>
    </XStack>
  );
}
