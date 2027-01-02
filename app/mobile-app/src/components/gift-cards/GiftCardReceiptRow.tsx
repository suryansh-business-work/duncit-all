import { Text, XStack } from 'tamagui';

import { RollingNumber } from '@/animations/RollingNumber';

/** One receipt line on the gift card success panel. */
export function GiftCardReceiptRow({
  label,
  value,
  bold = false,
}: Readonly<{ label: string; value: string; bold?: boolean }>) {
  return (
    <XStack justifyContent="space-between" alignItems="center" gap={12}>
      <Text
        fontSize={bold ? 18 : 14}
        fontWeight={bold ? '700' : '400'}
        color={bold ? '$color' : '$muted'}
      >
        {label}
      </Text>
      {/* Only the amount paid is bold: its digits roll. */}
      {bold ? (
        <RollingNumber
          value={value}
          fontSize={18}
          lineHeight={26}
          fontWeight="700"
          color="$color"
        />
      ) : (
        <Text flexShrink={1} fontSize={14} fontWeight="600" color="$color" textAlign="right">
          {value}
        </Text>
      )}
    </XStack>
  );
}
