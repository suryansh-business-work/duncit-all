import type { ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { XStack, YStack } from 'tamagui';

import { AppBackground } from '@/components/AppBackground';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { NotificationsBell } from '@/components/notifications';
import { useBottomNavSpace } from '@/hooks/useBottomNavSpace';

import { VenuePicker } from './VenuePicker';

/**
 * The frame of every Venue Studio tab: the app ground, the venue picker and
 * the notifications bell along the top, then the tab's content, scrolling and
 * pull-to-refresh, clear of the tab bar.
 */
export function VenueTabScreen({
  testID,
  children,
}: Readonly<{ testID: string; children: ReactNode }>) {
  const bottom = useBottomNavSpace();
  return (
    <YStack flex={1} testID={testID}>
      <AppBackground />
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <XStack alignItems="center" gap={12} paddingHorizontal={16} paddingVertical={8}>
          <VenuePicker />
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
