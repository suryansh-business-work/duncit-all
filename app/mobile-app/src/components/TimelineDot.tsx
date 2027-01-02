import { YStack } from 'tamagui';

/** The dot that marks one step of a timeline, level with its first line. */
export function TimelineDot({ testID }: Readonly<{ testID: string }>) {
  return (
    <YStack
      testID={testID}
      width={10}
      height={10}
      marginTop={4}
      borderRadius={999}
      backgroundColor="$primary"
    />
  );
}
