import type { ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { XStack, YStack } from 'tamagui';

import { AIRY_SPACE } from '@/components/ui-standard';

const SHADOW_OFFSET = { width: 0, height: -4 };

/** A page's main actions, pinned under the scroll. mWeb twin: PinnedBottomBar. */
export function PinnedBottomBar({
  children,
  testID,
}: Readonly<{ children: ReactNode; testID: string }>) {
  return (
    <YStack
      testID={testID}
      backgroundColor="$surface"
      shadowColor="#000000"
      shadowOpacity={0.06}
      shadowRadius={16}
      shadowOffset={SHADOW_OFFSET}
    >
      <SafeAreaView edges={['bottom']}>
        <XStack gap={12} paddingVertical={12} paddingHorizontal={AIRY_SPACE.gutter}>
          {children}
        </XStack>
      </SafeAreaView>
    </YStack>
  );
}
