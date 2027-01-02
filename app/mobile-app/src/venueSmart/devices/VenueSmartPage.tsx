import { useState, type ReactNode } from 'react';
import { YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { EmptyState } from '@/components/EmptyState';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { ScreenFooterProvider } from '@/components/ScreenFooter';
import { StackScreen } from '@/components/StackScreen';
import { useMyVenues } from '@/hooks/useMyVenues';
import { useTranslation } from '@/hooks/useTranslation';

import { VenuePickBar } from '../shared/VenuePick';
import { VenueSmartGate } from '../shared/VenueSmartGate';
import { LoadStates } from './LoadStates';

type VenueContent = (venueId: string) => ReactNode;

/** The venue every Venue Studio screen shares (the one picked at the top), or why there is none yet. */
function VenueLoader({
  testID,
  retry,
  children,
}: Readonly<{ testID: string; retry: () => void; children: VenueContent }>) {
  const { t } = useTranslation();
  const { venues, venue, venueId, selectVenue, isLoading, error } = useMyVenues();
  const state = { loading: isLoading, failed: error !== null, off: false, retry };
  return (
    <>
      <VenuePickBar venues={venues} venue={venue} onSelect={selectVenue} />
      <LoadStates state={state} testID={`${testID}-venue`}>
        {venueId ? (
          children(venueId)
        ) : (
          <EmptyState
            testID={`${testID}-no-venue`}
            icon="storefront"
            title={t('venueSmartCameras.common.noVenue')}
            hint={t('venueSmartCameras.common.noVenueHint')}
          />
        )}
      </LoadStates>
    </>
  );
}

/** Retry loads the venues again by mounting their loader afresh. */
function VenueScope({ testID, children }: Readonly<{ testID: string; children: VenueContent }>) {
  const [attempt, setAttempt] = useState(0);
  return (
    <VenueLoader key={attempt} testID={testID} retry={() => setAttempt((n) => n + 1)}>
      {children}
    </VenueLoader>
  );
}

interface Props {
  title: string;
  testID: string;
  /** The screen's feature flag(s): off shows the switched-off note. */
  on: boolean;
  children: VenueContent;
}

/**
 * A Venue Smart stack screen: the back bar and title, the switched-off note
 * while its feature is off, then a pull-to-refresh page about the picked venue.
 */
export function VenueSmartPage({ title, testID, on, children }: Readonly<Props>) {
  return (
    <StackScreen title={title} testID={testID}>
      <VenueSmartGate on={on}>
        <ScreenFooterProvider>
          <RefreshScrollView
            flex={1}
            contentContainerStyle={{
              paddingHorizontal: spacing.screen,
              paddingTop: 8,
              paddingBottom: 32,
            }}
            showsVerticalScrollIndicator={false}
          >
            <YStack gap={16}>
              <VenueScope testID={testID}>{children}</VenueScope>
            </YStack>
          </RefreshScrollView>
        </ScreenFooterProvider>
      </VenueSmartGate>
    </StackScreen>
  );
}
