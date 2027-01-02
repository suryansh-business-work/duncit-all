import type { ReactNode } from 'react';
import { YStack } from 'tamagui';
import { dock } from '@duncit/auth-tokens';

import { useVenueToastStore } from '@/stores/venue-toast.store';

/**
 * Keeps a pushed screen's foot (a composer, a pinned button) above the venue's
 * waiting-requests card while it shows. Tabs do it through `useBottomNavSpace`.
 */
export function VenueToastSpace({
  active,
  children,
}: Readonly<{ active: boolean; children: ReactNode }>) {
  const height = useVenueToastStore((s) => s.height);
  return (
    <YStack
      flex={1}
      testID="venue-toast-space"
      paddingBottom={active && height > 0 ? height + dock.gap : 0}
    >
      {children}
    </YStack>
  );
}
