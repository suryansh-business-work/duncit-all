import type { ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { XStack, YStack } from 'tamagui';

import { AppBackground } from '@/components/AppBackground';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { NotificationsBell } from '@/components/notifications';
import { useBottomNavSpace } from '@/hooks/useBottomNavSpace';
import { currentStudio } from '@studio/variant/currentStudio';
import { useVenueDevice } from '@studio/venueSmart/device/deviceSession.store';
import { DeviceVenueTitle } from '@studio/venueSmart/device/DeviceVenueTitle';

import { StudioTitle } from './StudioTitle';
import { VenuePicker } from './VenuePicker';

/** The top row's title: a paired device's venue, Venue Studio's picker, or the app's name. */
function TabTitle({ deviceVenue }: Readonly<{ deviceVenue: string | null }>) {
  if (deviceVenue !== null) return <DeviceVenueTitle name={deviceVenue} />;
  return currentStudio().id === 'venue' ? <VenuePicker /> : <StudioTitle />;
}

/**
 * The frame of every studio app tab: the app ground, the top row (Venue
 * Studio's venue picker, or the app's name) with the notifications bell, then
 * the tab's content, scrolling and pull-to-refresh, clear of the tab bar. A
 * paired venue device shows its venue's name and no bell: it has no account.
 */
export function StudioTabScreen({
  testID,
  children,
}: Readonly<{ testID: string; children: ReactNode }>) {
  const bottom = useBottomNavSpace();
  const device = useVenueDevice();
  return (
    <YStack flex={1} testID={testID}>
      <AppBackground />
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <XStack alignItems="center" gap={12} paddingHorizontal={16} paddingVertical={8}>
          <TabTitle deviceVenue={device?.venueName ?? null} />
          {device ? null : <NotificationsBell />}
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
