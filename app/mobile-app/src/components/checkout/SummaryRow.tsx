import { Text, XStack } from 'tamagui';

import { spacing } from '@duncit/auth-tokens';
import { RollingNumber } from '@/animations/RollingNumber';

export type SummaryRowProps = Readonly<{
  label: string;
  value: string;
  bold?: boolean;
  tone?: string;
  testID?: string;
  /** The total: its digits roll when it changes. */
  rolls?: boolean;
}>;

/** One label · value line of the order summary; `bold` is the total, `tone` a
 * coloured deduction. */
export function SummaryRow({ label, value, bold, tone, testID, rolls }: SummaryRowProps) {
  const labelColor = tone ?? (bold ? '$color' : '$muted');
  return (
    <XStack gap={spacing.sm} testID={testID} justifyContent="space-between" alignItems="center">
      <Text
        flexShrink={1}
        fontSize={bold ? 15 : 13}
        fontWeight={bold ? '700' : '500'}
        color={labelColor}
      >
        {label}
      </Text>
      {rolls ? (
        <RollingNumber
          value={value}
          fontSize={16}
          lineHeight={22}
          fontWeight="700"
          color="$color"
        />
      ) : (
        <Text
          fontSize={bold ? 16 : 13}
          fontWeight={bold ? '700' : '600'}
          color={tone ?? '$color'}
          numberOfLines={1}
        >
          {value}
        </Text>
      )}
    </XStack>
  );
}
