import type { ReactNode } from 'react';
import { YStack } from 'tamagui';

import { FooterBar } from '@/components/PinnedActions';
import { ScreenFooter } from '@/components/ScreenFooter';
import { useBottomInset } from '@/hooks/useBottomNavSpace';

/**
 * A survey step's actions, pinned under its scroll above the system bar (these
 * screens reserve no bottom safe area of their own). mWeb twin: the gate's
 * PinnedBottomBar.
 */
export function SurveyActions({
  children,
  testID,
}: Readonly<{ children: ReactNode; testID: string }>) {
  const bottomInset = useBottomInset();
  return (
    <ScreenFooter>
      <YStack paddingBottom={bottomInset}>
        <FooterBar testID={testID}>{children}</FooterBar>
      </YStack>
    </ScreenFooter>
  );
}
