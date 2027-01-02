import type { ReactNode } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { XStack } from 'tamagui';

import { FloatingBar } from '@/components/FloatingBar';

/** A page's main actions, floating over the foot of the scroll, which keeps
 * room for them from `onLayout`. mWeb twin: PinnedBottomBar. */
export function PinnedBottomBar({
  children,
  testID,
  onLayout,
}: Readonly<{
  children: ReactNode;
  testID: string;
  onLayout?: (event: LayoutChangeEvent) => void;
}>) {
  return (
    <FloatingBar testID={testID} onLayout={onLayout}>
      <XStack gap={12}>{children}</XStack>
    </FloatingBar>
  );
}
