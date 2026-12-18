import { Text, YStack } from 'tamagui';

/** One figure of a Venue Smart card: a big number over its plain name. */
export function Figure({
  label,
  value,
  testID,
  strong = false,
}: Readonly<{ label: string; value: string | number; testID: string; strong?: boolean }>) {
  return (
    <YStack
      testID={testID}
      aria-label={`${label}: ${value}`}
      flexGrow={1}
      flexBasis={90}
      gap={2}
      padding={12}
      borderRadius={16}
      backgroundColor={strong ? '$primarySoft' : '$soft'}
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
