import { Text, XStack, YStack } from 'tamagui';

import { BarRows, type BarRow } from '@/components/BarRows';
import { Card } from '@/components/Card';
import { RADII } from '@/constants/design';

export type { BarRow, BarSegment } from '@/components/BarRows';

interface Props {
  title: string;
  caption: string;
  rows: BarRow[];
  legend?: { label: string; color: string }[];
  empty: string;
  testID: string;
}

/**
 * The portal Dashboard's chart cards, drawn as horizontal bars: one row per
 * stage, priority, category or service, each bar scaled to the largest row,
 * its parts in the series' colours with a legend — the same numbers the
 * portal's charts plot.
 */
export function BarChartCard({ title, caption, rows, legend, empty, testID }: Readonly<Props>) {
  return (
    <Card title={title} testID={testID}>
      <Text color="$muted" fontSize="$2">
        {caption}
      </Text>
      {legend ? (
        <XStack gap="$3" flexWrap="wrap">
          {legend.map((item) => (
            <XStack key={item.label} alignItems="center" gap="$1.5">
              <YStack
                width={10}
                height={10}
                borderRadius={RADII.sm / 4}
                backgroundColor={item.color}
              />
              <Text color="$muted" fontSize="$2">
                {item.label}
              </Text>
            </XStack>
          ))}
        </XStack>
      ) : null}
      <BarRows rows={rows} empty={empty} />
    </Card>
  );
}
