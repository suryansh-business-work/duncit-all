import type { ReactNode } from 'react';
import { Text, XStack } from 'tamagui';

/** A write's failure, in one plain line where it happened. */
export function ErrorLine({
  message,
  testID,
}: Readonly<{ message: string | null | undefined; testID: string }>) {
  if (!message) return null;
  return (
    <Text testID={testID} role="alert" fontSize={14} color="$danger">
      {message}
    </Text>
  );
}

/** A section's small heading. */
export function SectionTitle({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Text fontSize={15} fontWeight="700" color="$color" role="heading">
      {children}
    </Text>
  );
}

interface RowProps {
  label: string;
  value: string;
  strong?: boolean;
  tone?: 'good' | 'bad';
  testID?: string;
}

const TONE = { good: '$success', bad: '$danger' } as const;

/** One label and its amount on a line. */
export function MoneyRow({ label, value, strong = false, tone, testID }: Readonly<RowProps>) {
  const size = strong ? 18 : 15;
  return (
    <XStack
      testID={testID}
      justifyContent="space-between"
      alignItems="center"
      gap={12}
      minHeight={28}
    >
      <Text
        flex={1}
        fontSize={size}
        fontWeight={strong ? '700' : '400'}
        color={strong ? '$color' : '$muted'}
      >
        {label}
      </Text>
      <Text
        fontSize={size}
        fontWeight={strong ? '800' : '600'}
        color={tone ? TONE[tone] : '$color'}
      >
        {value}
      </Text>
    </XStack>
  );
}
