import type { ReactNode } from 'react';
import { YStack } from 'tamagui';

/** The bar held at the bottom of a gig screen. */
export function GigDock({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <YStack
      testID="gig-dock"
      gap={8}
      paddingHorizontal={16}
      paddingTop={12}
      paddingBottom={16}
      backgroundColor="$surface"
      borderTopLeftRadius={24}
      borderTopRightRadius={24}
    >
      {children}
    </YStack>
  );
}
