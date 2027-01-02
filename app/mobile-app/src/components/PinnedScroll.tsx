import type { ReactNode } from 'react';
import { YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { PinnedBottomBar } from '@/components/PinnedBottomBar';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { PAGE_CONTENT } from '@/components/ui-standard';
import { useMeasuredHeight } from '@/hooks/useMeasuredHeight';

/** A page whose main action is pinned to the foot of the screen: the page
 * scrolls, and keeps room for the bar it measured. */
export function PinnedScroll({
  children,
  bar,
  barTestID,
}: Readonly<{ children: ReactNode; bar: ReactNode; barTestID: string }>) {
  const measured = useMeasuredHeight();
  return (
    <>
      <RefreshScrollView
        flex={1}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          ...PAGE_CONTENT,
          gap: spacing.lg,
          paddingBottom: PAGE_CONTENT.paddingBottom + measured.height,
        }}
      >
        {children}
      </RefreshScrollView>
      <PinnedBottomBar testID={barTestID} onLayout={measured.onLayout}>
        <YStack flex={1} gap={8}>
          {bar}
        </YStack>
      </PinnedBottomBar>
    </>
  );
}
