import { Text, XStack, YStack } from 'tamagui';

interface Props {
  title: string;
  /** Second lines, blank ones left out. */
  details?: readonly (string | null | undefined)[];
  /** The row's headline number, at its end. */
  value?: string;
  onPress?: () => void;
  testID: string;
}

/** One row of an analytics table on a phone: a title and its details, its number at the end. */
export function InfoRow({ title, details = [], value, onPress, testID }: Readonly<Props>) {
  return (
    <XStack
      alignItems="center"
      gap="$2"
      paddingVertical="$2"
      borderTopWidth={1}
      borderColor="$borderColor"
      role={onPress ? 'button' : undefined}
      aria-label={onPress ? title : undefined}
      onPress={onPress}
      pressStyle={onPress ? { backgroundColor: '$soft' } : undefined}
      testID={testID}
    >
      <YStack flex={1}>
        <Text fontWeight="600" numberOfLines={2}>
          {title}
        </Text>
        {details.map((line) =>
          line ? (
            <Text key={line} color="$muted" fontSize="$2">
              {line}
            </Text>
          ) : null,
        )}
      </YStack>
      {value ? (
        <Text fontWeight="800" fontSize="$5">
          {value}
        </Text>
      ) : null}
    </XStack>
  );
}
