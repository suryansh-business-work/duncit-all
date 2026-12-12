import type { ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { XStack, YStack } from 'tamagui';

import { AppBackground } from '@/components/AppBackground';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { NotificationsBell } from '@/components/notifications';
import { useBottomNavSpace } from '@/hooks/useBottomNavSpace';
import { currentStudio } from '@studio/variant/currentStudio';

import { StudioTitle } from './StudioTitle';
import { VenuePicker } from './VenuePicker';

/**
 * The frame of every studio app tab: the app ground, the top row (Venue
 * Studio's venue picker, or the app's name) with the notifications bell, then
 * the tab's content, scrolling and pull-to-refresh, clear of the tab bar.
 */
export function StudioTabScreen({
  testID,
  children,
}: Readonly<{ testID: string; children: ReactNode }>) {
  const bottom = useBottomNavSpace();
  return (
    <YStack flex={1} testID={testID}>
      <AppBackground />
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <XStack alignItems="center" gap={12} paddingHorizontal={16} paddingVertical={8}>
          {currentStudio().id === 'venue' ? <VenuePicker /> : <StudioTitle />}
          <NotificationsBell />
        </XStack>
        <RefreshScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 16, paddingBottom: bottom }}
        >
          <YStack gap={24}>{children}</YStack>
        </RefreshScrollView>
      </SafeAreaView>
    </YStack>
  );
}
