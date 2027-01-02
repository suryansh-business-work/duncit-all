import { Text, XStack, YStack } from 'tamagui';
import { STUDIO_BAR_PATTERN, studioBarHeight, type StudioTrendBar } from '@duncit/utils';

import { spacing } from '@duncit/auth-tokens';
import { useDateFormat } from '@/hooks/useDateFormat';

interface Props {
  bars: readonly StudioTrendBar[];
  /** The figure over a bar, short (₹1.2k, 12). */
  format: (value: number) => string;
  /** Names the chart (`<testID>-bars`) and each bar (`<testID>-bar-<start>`). */
  testID: string;
  height?: number;
}

/**
 * A period's figure, one bar per week or month. Each bar carries its figure
 * over it (zero included, drawn as a thin line) and its week or month under
 * it. The chart is one image to a screen
 * reader, named by the whole series, so nothing in it needs seeing.
 */
export function TrendBars({ bars, format, testID, height = 150 }: Readonly<Props>) {
  const fmt = useDateFormat();
  const max = Math.max(...bars.map((bar) => bar.value), 0);
  const named = bars.map((bar) => ({
    ...bar,
    name: fmt.formatPattern(bar.start, STUDIO_BAR_PATTERN[bar.unit]),
    figure: format(bar.value),
  }));
  const summary = named.map((bar) => `${bar.name} ${bar.figure}`).join(', ');

  return (
    <XStack
      testID={`${testID}-bars`}
      role="img"
      aria-label={summary}
      height={height}
      gap={spacing.sm}
      alignItems="flex-end"
    >
      {named.map((bar) => {
        const barHeight = studioBarHeight(bar.value, max);
        return (
          <YStack key={bar.start} flex={1} height="100%" alignItems="center" gap={4}>
            <Text fontSize={10} fontWeight="700" color="$color" numberOfLines={1}>
              {bar.figure}
            </Text>
            <YStack
              flex={1}
              width="100%"
              maxWidth={32}
              borderRadius={8}
              overflow="hidden"
              justifyContent="flex-end"
            >
              <YStack
                testID={`${testID}-bar-${bar.start}`}
                width="100%"
                height={barHeight > 0 ? `${barHeight}%` : 0}
                minHeight={spacing.xs}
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
