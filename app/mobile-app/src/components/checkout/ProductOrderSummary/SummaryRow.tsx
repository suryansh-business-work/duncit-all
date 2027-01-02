import { Text, XStack } from 'tamagui';

import { RollingNumber } from '@/animations/RollingNumber';

export function Row({
  label,
  value,
  bold,
  rolls,
}: Readonly<{ label: string; value: string; bold?: boolean; rolls?: boolean }>) {
  return (
    <XStack justifyContent="space-between" alignItems="center" gap={12}>
      <Text
        flex={1}
        fontSize={bold ? 15 : 13}
        fontWeight={bold ? '700' : '600'}
        color={bold ? '$color' : '$muted'}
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
          color="$color"
          numberOfLines={1}
        >
          {value}
        </Text>
      )}
    </XStack>
  );
}
