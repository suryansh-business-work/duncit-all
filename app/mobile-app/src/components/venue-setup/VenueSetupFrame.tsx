import type { ReactNode } from 'react';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { RiseItem } from '@/animations/RiseItem';
import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { ScreenFooterProvider } from '@/components/ScreenFooter';
import { StackScreen } from '@/components/StackScreen';
import { VenueSwitcher } from '@/components/studio';
import { useTranslation } from '@/hooks/useTranslation';
import { useVenuesWithSettings, type SettingsVenue } from '@/hooks/useVenuesWithSettings';

interface Props {
  /** The page's title and hint, already translated (`mweb.studioOptions.*`). */
  title: string;
  hint: string;
  /** The ⓘ text beside the title (`studioMenu.info.*`), for a term a partner may not know. */
  info?: string;
  testID: string;
  /** The page body for the picked venue; `refetch` re-reads the venues (their settings). */
  children: (venue: SettingsVenue, refetch: () => void) => ReactNode;
}

/**
 * A Venue Options page in the app — the RN twin of the Partner app's
 * VenueSetupPage: its title, the venue switcher, its hint and its body for the
 * picked venue at ANY status, so a draft or a venue under review can be set up
 * before it is approved. Loading, a failed load (with Try again) and no venue
 * yet each say so; the body is keyed on the venue, so switching starts fresh.
 */
export function VenueSetupFrame({ title, hint, info, testID, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const { venues, venue, venueId, selectVenue, isLoading, error, refetch } =
    useVenuesWithSettings();

  return (
    <StackScreen title={title} testID={testID} info={info}>
      <ScreenFooterProvider>
        <RefreshScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <YStack
            gap={spacing.sectionGap}
            paddingVertical={16}
            paddingHorizontal={spacing.screen}
            paddingBottom={48}
          >
            {isLoading ? (
              <Spinner
                role="progressbar"
                aria-label={t('mweb.a11y.loading')}
                testID={`${testID}-loading`}
                color="$primary"
              />
            ) : null}
            <VenueSwitcher venues={venues} venueId={venueId} onSelect={selectVenue} />
            <RiseItem index={0}>
              <Text fontSize={13} color="$muted">
                {hint}
              </Text>
            </RiseItem>
            {error ? (
              <LoadErrorNotice testID={`${testID}-error`} message={error} onRetry={refetch} />
            ) : null}
            {!isLoading && !error && venues.length === 0 ? (
              <Text testID={`${testID}-empty`} fontSize={14} color="$muted">
                {t('mweb.venueSettingsPage.noVenues')}
              </Text>
            ) : null}
            {venue ? (
              <RiseItem key={venue.id} index={1}>
                {children(venue, refetch)}
              </RiseItem>
            ) : null}
          </YStack>
        </RefreshScrollView>
      </ScreenFooterProvider>
    </StackScreen>
  );
}
