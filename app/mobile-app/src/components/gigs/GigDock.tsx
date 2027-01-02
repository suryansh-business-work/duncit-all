import type { ReactNode } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { YStack } from 'tamagui';

import { FloatingBar } from '@/components/FloatingBar';

/** The bar floating at the foot of a gig screen. */
export function GigDock({
  children,
  onLayout,
}: Readonly<{ children: ReactNode; onLayout?: (event: LayoutChangeEvent) => void }>) {
  return (
    <FloatingBar testID="gig-dock" onLayout={onLayout}>
      <YStack gap={8}>{children}</YStack>
    </FloatingBar>
  );
}
