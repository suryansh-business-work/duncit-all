import { Text, YStack } from 'tamagui';

import { UI_SIZE } from './tokens';

/**
 * A ticket's date: the day over the short month, on a soft square. The card
 * around it speaks the whole date, so this stays out of the screen reader's
 * way. mWeb twin: ui-standard/DateBlock.
 */
export function DateBlock({
  day,
  month,
  testID,
}: Readonly<{ day: string; month: string; testID?: string }>) {
  return (
    <YStack
      testID={testID}
      aria-hidden
      width={UI_SIZE.dateBlock}
      height={UI_SIZE.dateBlock}
      borderRadius={16}
      alignItems="center"
      justifyContent="center"
      backgroundColor="$soft"
    >
      <Text fontSize={18} lineHeight={24} fontWeight="700" color="$accent">
        {day}
      </Text>
      <Text fontSize={11} lineHeight={14} fontWeight="700" color="$muted" textTransform="uppercase">
        {month}
      </Text>
    </YStack>
  );
}
