import { Text, XStack, YStack } from 'tamagui';

import { useDateFormat } from '@/hooks/useDateFormat';

/** One bar of a dashboard chart: a week or a month as the server cut it, and its figure. */
export interface TrendBar {
  start: string;
  unit: 'WEEK' | 'MONTH';
  value: number;
}

/** The axis name of a bar: its month ("Oct"), or the day its week starts ("12 Oct"). */
const BAR_PATTERN: Record<TrendBar['unit'], string> = { MONTH: 'MMM', WEEK: 'd MMM' };

/** The smallest a bar with something in it is drawn, so a small week still shows. */
const MIN_FILLED = 4;

interface Props {
  bars: readonly TrendBar[];
  /** The figure over a bar, short (₹1.2k, 12). */
  format: (value: number) => string;
  /** Names the chart (`<testID>-bars`) and each bar (`<testID>-bar-<start>`). */
  testID: string;
  height?: number;
}

/**
 * A period's figure, one bar per week or month. Each bar carries its figure
 * over it and its week or month under it. The chart is one image to a screen
 * reader, named by the whole series, so nothing in it needs seeing.
 */
export function TrendBars({ bars, format, testID, height = 150 }: Readonly<Props>) {
  const fmt = useDateFormat();
  const max = Math.max(...bars.map((bar) => bar.value), 0);
  const named = bars.map((bar) => ({
    ...bar,
    name: fmt.formatPattern(bar.start, BAR_PATTERN[bar.unit]),
    figure: format(bar.value),
  }));
  const summary = named.map((bar) => `${bar.name} ${bar.figure}`).join(', ');

  return (
    <XStack
      testID={`${testID}-bars`}
      role="img"
      aria-label={summary}
      height={height}
      gap={6}
      alignItems="flex-end"
    >
      {named.map((bar) => {
        const share = max > 0 ? bar.value / max : 0;
        return (
          <YStack key={bar.start} flex={1} height="100%" alignItems="center" gap={4}>
            <Text fontSize={10} fontWeight="700" color="$color" numberOfLines={1}>
              {bar.value > 0 ? bar.figure : ''}
            </Text>
            <YStack
              flex={1}
              width="100%"
              maxWidth={32}
              borderRadius={8}
              overflow="hidden"
              justifyContent="flex-end"
              backgroundColor="$soft"
            >
              <YStack
                testID={`${testID}-bar-${bar.start}`}
                width="100%"
                height={bar.value > 0 ? `${Math.max(share * 100, MIN_FILLED)}%` : 0}
                borderRadius={8}
                backgroundColor="$primary"
              />
            </YStack>
            <Text fontSize={10} fontWeight="600" color="$muted" numberOfLines={1}>
              {bar.name}
            </Text>
          </YStack>
        );
      })}
    </XStack>
  );
}
