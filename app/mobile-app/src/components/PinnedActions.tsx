import type { ReactNode } from 'react';
import { YStack } from 'tamagui';
import { dock, spacing } from '@duncit/auth-tokens';

import { FLOATING_SURFACE } from '@/components/FloatingBar';
import { ScreenFooter } from '@/components/ScreenFooter';

interface Props {
  children: ReactNode;
  testID?: string;
}

/** The floating bar surface laid out in the column, under a scroll: it covers
 * nothing, so the scroll above it needs no reserved room. */
export function FooterBar({ children, testID }: Readonly<Props>) {
  return (
    <YStack
      testID={testID}
      marginHorizontal={dock.inset}
      marginBottom={dock.gap}
      padding={spacing.md}
      gap={spacing.sm}
      {...FLOATING_SURFACE}
    >
      {children}
    </YStack>
  );
}

/** A screen's main action, kept under the scroll of the nearest
 * ScreenFooterProvider; with none it is drawn where it stands. */
export function PinnedActions({ children, testID }: Readonly<Props>) {
  return (
    <ScreenFooter>
      <FooterBar testID={testID}>{children}</FooterBar>
    </ScreenFooter>
  );
}
