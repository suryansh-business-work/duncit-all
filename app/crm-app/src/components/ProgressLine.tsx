import { YStack } from 'tamagui';

import { RADII } from '@/constants/design';

interface Props {
  /** 0 to 100. */
  value: number;
  label: string;
  tone?: 'success' | 'warning' | 'danger' | 'accentText';
  testID?: string;
}

const HEIGHT = 6;

/** A thin progress bar, read out with its name and value. */
export function ProgressLine({ value, label, tone = 'accentText', testID }: Readonly<Props>) {
  const now = Math.min(100, Math.max(0, value));
  return (
    <YStack
      accessible
      role="progressbar"
      aria-label={label}
      accessibilityValue={{ min: 0, max: 100, now }}
      height={HEIGHT}
      borderRadius={RADII.pill}
      backgroundColor="$soft"
      overflow="hidden"
      testID={testID}
    >
      <YStack height="100%" width={`${now}%`} backgroundColor={`$${tone}`} />
    </YStack>
  );
}
