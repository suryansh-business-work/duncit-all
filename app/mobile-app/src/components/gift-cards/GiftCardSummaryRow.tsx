import { Text, XStack, YStack } from 'tamagui';

import { RollingNumber } from '@/animations/RollingNumber';

interface Props {
  label: string;
  value: string;
  /** The total row: 700 and ink on both sides. */
  bold?: boolean;
  testID?: string;
}

/** One row of the gift-card checkout summary: label muted, value ink. mWeb
 * twin: gift-card-checkout-page's SummaryRow. */
export function GiftCardSummaryRow({
  label,
  value,
  bold = false,
  testID = 'gift-card-summary-row',
}: Readonly<Props>) {
  const size = bold ? 16 : 14;
  return (
    <XStack testID={testID} justifyContent="space-between" gap={10}>
      <Text fontSize={size} fontWeight={bold ? '700' : '500'} color={bold ? '$color' : '$muted'}>
        {label}
      </Text>
      {/* The bold row is the total: its digits roll. */}
      {bold ? (
        <YStack flex={1} alignItems="flex-end">
          <RollingNumber
            testID={`${testID}-value`}
            value={value}
            fontSize={size}
            lineHeight={22}
            fontWeight="700"
            color="$color"
          />
        </YStack>
      ) : (
        <Text
          testID={`${testID}-value`}
          flex={1}
          fontSize={size}
          fontWeight="600"
          color="$color"
          textAlign="right"
          numberOfLines={1}
        >
          {value}
        </Text>
      )}
    </XStack>
  );
}
