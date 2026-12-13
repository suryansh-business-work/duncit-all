import { Text, XStack, YStack } from 'tamagui';
import { compactAmount } from '@duncit/utils';

import { useDateFormat } from '@/hooks/useDateFormat';

import type { EarningBar } from './useStudioEarnings';

/** The axis name of a bar: its month ("Oct"), or the day its week starts ("12 Oct"). */
const BAR_PATTERN: Record<EarningBar['unit'], string> = { MONTH: 'MMM', WEEK: 'd MMM' };

/** The smallest a bar with money in it is drawn, so a small week still shows. */
const MIN_FILLED = 4;

interface Props {
  bars: readonly EarningBar[];
  currency: string;
  height?: number;
}

/**
 * The earnings of a period, one bar per week or month as the server cut it.
 * Each bar carries its amount, short (1.2k, 3.4L), over it and its week or
 * month under it. The chart is one image to a screen reader, named by the
 * whole series, so nothing in it needs seeing.
 */
export function EarningsBars({ bars, currency, height = 150 }: Readonly<Props>) {
  const fmt = useDateFormat();
  const max = Math.max(...bars.map((bar) => bar.earning), 0);
  const named = bars.map((bar) => ({
    ...bar,
    name: fmt.formatPattern(bar.start, BAR_PATTERN[bar.unit]),
    amount: `${currency}${compactAmount(bar.earning)}`,
  }));
  const summary = named.map((bar) => `${bar.name} ${bar.amount}`).join(', ');

  return (
    <XStack
      testID="earnings-bars"
      role="img"
      aria-label={summary}
      height={height}
      gap={6}
      alignItems="flex-end"
    >
      {named.map((bar) => {
        const share = max > 0 ? bar.earning / max : 0;
        return (
          <YStack key={bar.start} flex={1} height="100%" alignItems="center" gap={4}>
            <Text fontSize={10} fontWeight="700" color="$color" numberOfLines={1}>
              {bar.earning > 0 ? bar.amount : ''}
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
                testID={`earnings-bar-${bar.start}`}
                width="100%"
                height={bar.earning > 0 ? `${Math.max(share * 100, MIN_FILLED)}%` : 0}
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
