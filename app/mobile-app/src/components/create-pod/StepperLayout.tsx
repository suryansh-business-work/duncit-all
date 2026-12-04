import type { ReactNode } from 'react';
import { YStack } from 'tamagui';

import { RefreshScrollView } from '@/components/PullToRefresh';

interface Props {
  /** Above the steps, scrolling with them (the commission banner, a host-again notice). */
  header?: ReactNode;
  /** The step on screen. */
  children: ReactNode;
  /** The Back / Next / Create Pod row. */
  footer: ReactNode;
}

/**
 * The Create a Pod page: the steps scroll, and the action row stays pinned to
 * the bottom of the screen, so Next is always one tap away — as on mWeb. The
 * wizard is a stack screen with no bottom nav, so the row replaces it rather
 * than stacking a second bar on top of one. StackScreen keeps it clear of the
 * home indicator.
 */
export function StepperLayout({ header, children, footer }: Readonly<Props>) {
  return (
    <YStack flex={1}>
      <RefreshScrollView flex={1} showsVerticalScrollIndicator={false}>
        {header}
        {children}
      </RefreshScrollView>
      <YStack
        testID="create-pod-footer"
        padding={16}
        backgroundColor="$surface"
        borderTopWidth={1}
        borderTopColor="$borderColor"
      >
        {footer}
      </YStack>
    </YStack>
  );
}
