import type { ReactNode } from 'react';
import { Text, YStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';

/** One part of the home: its heading above its card. mWeb twin: HomeCard in @duncit/venue-smart. */
export function HomeSection({
  title,
  testID,
  children,
}: Readonly<{ title: string; testID: string; children: ReactNode }>) {
  return (
    <YStack testID={testID} gap={12}>
      <Text role="heading" fontSize={18} fontWeight="700" color="$color">
        {title}
      </Text>
      <SurfaceCard paddingVertical={8}>{children}</SurfaceCard>
    </YStack>
  );
}
