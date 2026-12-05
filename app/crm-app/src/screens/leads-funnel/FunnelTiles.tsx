import { Text, XStack, YStack } from 'tamagui';

import { RADII } from '@/constants/design';
import type { FunnelTile } from '@/features/leads-funnel/funnelTiles';

/**
 * The funnel's KPI tiles, two to a row: the number, its name, and for the
 * rates and estimates the sentence that says how it is worked out.
 */
export function FunnelTiles({ tiles }: Readonly<{ tiles: readonly FunnelTile[] }>) {
  return (
    <XStack flexWrap="wrap" gap="$2">
      {tiles.map((tile) => (
        <YStack
          key={tile.key}
          flexBasis="46%"
          flexGrow={1}
          gap="$1"
          padding="$3"
          borderRadius={RADII.md}
          borderWidth={1}
          borderColor="$borderColor"
          backgroundColor="$surface"
          accessible
          aria-label={[`${tile.label}: ${tile.value}`, tile.hint].filter(Boolean).join('. ')}
          testID={`funnel-tile-${tile.key}`}
        >
          <Text
            color="$muted"
            fontSize="$1"
            fontWeight="700"
            letterSpacing={0.4}
            textTransform="uppercase"
          >
            {tile.label}
          </Text>
          <Text fontSize="$7" fontWeight="800">
            {tile.value}
          </Text>
          {tile.hint ? (
            <Text color="$muted" fontSize="$1">
              {tile.hint}
            </Text>
          ) : null}
        </YStack>
      ))}
    </XStack>
  );
}
