import type { ReactNode } from 'react';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { YStack } from 'tamagui';

import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';

import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { VenueSmartGate } from '../shared/VenueSmartGate';
import { PosVenue } from './PosVenue';

interface Props {
  title: string;
  testID: string;
  children: (venueId: string) => ReactNode;
}

/** A POS stack screen: the back bar and title, switched off while POS is off, then the picked venue's content. */
export function PosPage({ title, testID, children }: Readonly<Props>) {
  const isOn = useVenueSmartFlags();
  return (
    <StackScreen title={title} testID={testID}>
      <VenueSmartGate on={isOn(VENUE_SMART_FLAGS.POS)}>
        <PosVenue inset>{children}</PosVenue>
      </VenueSmartGate>
    </StackScreen>
  );
}

/** The page's scrolling body, pull-to-refresh included. */
export function PosScroll({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <RefreshScrollView
      flex={1}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
    >
      <YStack gap={16}>{children}</YStack>
    </RefreshScrollView>
  );
}

/** The one main action, pinned under the page. */
export function PosFooter({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <YStack
      paddingHorizontal={16}
      paddingVertical={12}
      gap={8}
      borderTopWidth={1}
      borderColor="$cardBorder"
      backgroundColor="$surface"
    >
      {children}
    </YStack>
  );
}
