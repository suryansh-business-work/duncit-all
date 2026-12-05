import { Text, XStack, YStack } from 'tamagui';

import { RADII } from '@/constants/design';

/** One coloured part of a bar, e.g. the venue leads in a stage. Colour is a theme token. */
export interface BarSegment {
  /** Which series this part is (venue, host, count). */
  key: string;
  value: number;
  color: string;
}

export interface BarRow {
  key: string;
  label: string;
  segments: BarSegment[];
  /** What a screen reader says for the row, numbers included. */
  description: string;
  /** Shown instead of the bare total (a share). */
  value?: string;
}

interface Props {
  rows: BarRow[];
  empty: string;
}

const BAR_HEIGHT = 12;
const totalOf = (row: BarRow) => row.segments.reduce((sum, segment) => sum + segment.value, 0);

/** Horizontal bars, one per row, each scaled to the largest, its parts in the series' colours. */
export function BarRows({ rows, empty }: Readonly<Props>) {
  const max = Math.max(1, ...rows.map(totalOf));
  if (!rows.some((row) => totalOf(row) > 0)) {
    return (
      <Text color="$muted" paddingVertical="$3" textAlign="center">
        {empty}
      </Text>
    );
  }
  return (
    <>
      {rows.map((row) => (
        <YStack key={row.key} gap="$1" accessible aria-label={row.description}>
          <XStack justifyContent="space-between" gap="$2">
            <Text flex={1} fontSize="$3" numberOfLines={1}>
              {row.label}
            </Text>
            <Text fontSize="$3" fontWeight="700">
              {row.value ?? totalOf(row)}
            </Text>
          </XStack>
          <XStack
            height={BAR_HEIGHT}
            borderRadius={RADII.pill}
            backgroundColor="$soft"
            overflow="hidden"
          >
            {row.segments.map((segment) =>
              segment.value > 0 ? (
                <YStack
                  key={segment.key}
                  width={`${(segment.value / max) * 100}%`}
                  backgroundColor={segment.color}
                />
              ) : null,
            )}
          </XStack>
        </YStack>
      ))}
    </>
  );
}
