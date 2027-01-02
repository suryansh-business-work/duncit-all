import { Text, XStack, YStack } from 'tamagui';

/** One list's rules, numbered: the strongest reason first. mWeb twin: OrderingReasons. */
export function OrderingReasons({ points }: Readonly<{ points: string[] }>) {
  return (
    <YStack gap={14}>
      {points.map((point, index) => (
        <XStack key={point} gap={14}>
          <YStack
            width={24}
            height={24}
            borderRadius={12}
            backgroundColor="$primary"
            alignItems="center"
            justifyContent="center"
          >
            <Text fontSize={12} fontWeight="700" color="$onPrimary">
              {index + 1}
            </Text>
          </YStack>
          <Text flex={1} fontSize={14} lineHeight={20} color="$color">
            {point}
          </Text>
        </XStack>
      ))}
    </YStack>
  );
}
