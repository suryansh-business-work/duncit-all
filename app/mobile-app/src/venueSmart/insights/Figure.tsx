import { Text, YStack } from 'tamagui';

/** One figure of a Venue Smart card: a big number over its plain name. */
export function Figure({
  label,
  value,
  testID,
  strong = false,
  plain = false,
  centered = false,
  labelFirst = false,
}: Readonly<{
  label: string;
  value: string | number;
  testID: string;
  strong?: boolean;
  /** No tile behind it: the home's figures sit straight on their card. */
  plain?: boolean;
  centered?: boolean;
  /** The name over the number, as the home's orders and average read. */
  labelFirst?: boolean;
}>) {
  const tile = strong ? '$primarySoft' : '$soft';
  return (
    <YStack
      testID={testID}
      aria-label={`${label}: ${value}`}
      flexGrow={1}
      flexBasis={90}
      gap={2}
      flexDirection={labelFirst ? 'column-reverse' : 'column'}
      padding={plain ? 0 : 12}
      borderRadius={16}
      backgroundColor={plain ? 'transparent' : tile}
      alignItems={centered ? 'center' : undefined}
    >
      <Text fontSize={26} fontWeight="800" color="$color">
        {value}
      </Text>
      <Text fontSize={13} color="$muted">
        {label}
      </Text>
    </YStack>
  );
}
