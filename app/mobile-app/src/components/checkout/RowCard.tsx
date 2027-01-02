import type { ReactNode } from 'react';
import { YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { SurfaceCard } from '@/components/SurfaceCard';

/** Rows split by hairlines. Each row draws its own top line and the first one's
 * is clipped away, so a row that renders nothing leaves no stray line behind. */
export function RowList({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <YStack overflow="hidden">
      <YStack marginTop={-1}>{children}</YStack>
    </YStack>
  );
}

/** A card of compact checkout rows. */
export function RowCard({ children, testID }: Readonly<{ children: ReactNode; testID?: string }>) {
  return (
    <SurfaceCard testID={testID} paddingVertical={0} paddingHorizontal={spacing.card}>
      <RowList>{children}</RowList>
    </SurfaceCard>
  );
}
