import type { ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { RiseItem } from '@/animations/RiseItem';
import { AppBackground } from '@/components/AppBackground';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { NotificationsBell } from '@/components/notifications';
import { useBottomNavSpace } from '@/hooks/useBottomNavSpace';

interface Props {
  testID: string;
  /** The top row's title: the venue picker, the studio's name or a paired device's venue. */
  title: ReactNode;
  /** Before the title: the Duncit app's way back out of the studio. */
  leading?: ReactNode;
  /** False where nobody is signed in (a paired venue device). */
  bell?: boolean;
  children: ReactNode;
}

/**
 * The frame of every studio tab, in the studio apps and in the Duncit app's
 * Studio alike: the app ground, the top row with the notifications bell, then
 * the tab's content, scrolling and pull-to-refresh, clear of the tab bar.
 */
export function StudioFrame({ testID, title, leading, bell = true, children }: Readonly<Props>) {
  const bottom = useBottomNavSpace();
  return (
    <YStack flex={1} testID={testID}>
      <AppBackground />
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <XStack alignItems="center" gap={12} paddingHorizontal={spacing.screen} paddingVertical={8}>
          {leading}
          {title}
          {bell ? <NotificationsBell /> : null}
        </XStack>
        <RefreshScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            padding: spacing.lg,
            paddingHorizontal: spacing.screen,
            paddingBottom: bottom,
          }}
        >
          <RiseItem index={0}>
            <YStack gap={spacing.sectionGap}>{children}</YStack>
          </RiseItem>
        </RefreshScrollView>
      </SafeAreaView>
    </YStack>
  );
}
