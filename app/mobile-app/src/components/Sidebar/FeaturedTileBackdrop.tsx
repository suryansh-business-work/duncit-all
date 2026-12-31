import { YStack } from 'tamagui';

/**
 * Behind the featured Quick Access tile (Earn with Duncit): the brand colour,
 * flat and still, with two soft circles of light in its corners. mWeb twin:
 * FEATURED_TILE_SX in QuickActionGrid.
 */
export function FeaturedTileBackdrop() {
  return (
    <YStack
      position="absolute"
      top={0}
      right={0}
      bottom={0}
      left={0}
      backgroundColor="$primary"
      pointerEvents="none"
    >
      <YStack
        position="absolute"
        top={-28}
        right={-28}
        width={84}
        height={84}
        borderRadius={42}
        backgroundColor="$onPrimary"
        opacity={0.12}
      />
      <YStack
        position="absolute"
        bottom={-36}
        left={-24}
        width={76}
        height={76}
        borderRadius={38}
        backgroundColor="$onPrimary"
        opacity={0.08}
      />
    </YStack>
  );
}
