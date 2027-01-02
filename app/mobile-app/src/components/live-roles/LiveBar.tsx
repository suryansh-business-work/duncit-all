import { YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';

const HEIGHT = 9;

/** How many of the booked guests have arrived, as a filled line. The words beside it say the count. */
export function LiveBar({ value, total }: Readonly<{ value: number; total: number }>) {
  const share = total > 0 ? Math.min(value / total, 1) : 0;
  return (
    <YStack
      testID="live-progress"
      aria-hidden
      height={HEIGHT}
      borderRadius={radii.pill}
      overflow="hidden"
      backgroundColor="$soft"
    >
      <YStack
        testID="live-progress-fill"
        height={HEIGHT}
        width={`${Math.round(share * 100)}%`}
        backgroundColor="$primary"
      />
    </YStack>
  );
}
