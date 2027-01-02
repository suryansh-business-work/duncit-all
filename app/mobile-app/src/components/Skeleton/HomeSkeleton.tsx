import { ScrollView, XStack, YStack } from 'tamagui';

import { radii } from '@duncit/auth-tokens';
import { Skeleton } from '@/components/Skeleton/Skeleton';
import { useLoadingRegion } from '@/components/Skeleton/useLoadingRegion';
import { AIRY_SPACE, UI_SIZE } from '@/components/ui-standard/tokens';
import { useBottomNavSpace } from '@/hooks/useBottomNavSpace';

/** The round status tiles, then the rounded category tiles. */
const ROWS = [32, 24];

/** Loading placeholder for the home feed (search · status · categories · pods). */
export function HomeSkeleton() {
  // Same reservation the loaded feed makes: this renders on the Home tab, where
  // the floating bottom nav overlays the scroll on top of the Android
  // navigation bar, and a 3-button bar needs more room than a gesture pill.
  const bottomSpace = useBottomNavSpace();
  const region = useLoadingRegion();
  return (
    <ScrollView showsVerticalScrollIndicator={false} testID="home-skeleton">
      <YStack gap={AIRY_SPACE.section} paddingTop={8} paddingBottom={bottomSpace} {...region}>
        <YStack gap={AIRY_SPACE.title} paddingTop={AIRY_SPACE.title}>
          <YStack paddingHorizontal={AIRY_SPACE.gutter}>
            <Skeleton width="100%" height={UI_SIZE.control} radius={999} />
          </YStack>
          {ROWS.map((radius) => (
            <XStack key={radius} gap={AIRY_SPACE.title} paddingHorizontal={AIRY_SPACE.gutter}>
              {Array.from({ length: 5 }, (_, i) => `tile-${i}`).map((key) => (
                <YStack key={key} gap={8} alignItems="center">
                  <Skeleton width={64} height={64} radius={radius} />
                  <Skeleton width={48} height={10} />
                </YStack>
              ))}
            </XStack>
          ))}
        </YStack>
        <YStack gap={AIRY_SPACE.title} paddingLeft={AIRY_SPACE.gutter}>
          <Skeleton width="50%" height={24} />
          <XStack gap={AIRY_SPACE.title}>
            {Array.from({ length: 2 }, (_, i) => `featured-${i}`).map((key) => (
              <Skeleton key={key} width={304} height={288} radius={radii.xs} />
            ))}
          </XStack>
        </YStack>
      </YStack>
    </ScrollView>
  );
}
