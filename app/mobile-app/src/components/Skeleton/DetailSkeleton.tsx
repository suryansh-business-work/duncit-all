import { XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { Skeleton } from '@/components/Skeleton/Skeleton';
import { useLoadingRegion } from '@/components/Skeleton/useLoadingRegion';

/** Loading placeholder for the pod/club details screens (hero + lines + blocks). */
export function DetailSkeleton({ testID = 'detail-skeleton' }: Readonly<{ testID?: string }>) {
  const region = useLoadingRegion();
  return (
    <YStack flex={1} testID={testID} {...region}>
      <Skeleton width="100%" height={300} radius={0} />
      <YStack padding={16} paddingHorizontal={spacing.screen} gap={12}>
        <Skeleton width="70%" height={24} />
        <XStack gap={8}>
          <Skeleton width={92} height={28} radius={999} />
          <Skeleton width={70} height={28} radius={999} />
          <Skeleton width={80} height={28} radius={999} />
        </XStack>
        <Skeleton width="100%" height={14} />
        <Skeleton width="92%" height={14} />
        <Skeleton width="60%" height={14} />
        <YStack gap={10} paddingTop={8}>
          {Array.from({ length: 3 }, (_, i) => `detail-row-${i}`).map((key) => (
            <Skeleton key={key} width="100%" height={52} radius={16} />
          ))}
        </YStack>
      </YStack>
    </YStack>
  );
}
