import { useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { sharedVenueCity } from '@duncit/utils';

import { RiseItem } from '@/animations/RiseItem';
import { TabScreen } from '@/components/TabScreen';
import { AdCard } from '@/components/ads/AdCard';
import { EmptyState } from '@/components/EmptyState';
import { SearchPill } from '@/components/pod-list/SearchPill';
import { interleaveAds, isAdEntry } from '@/components/ads/interleaveAds';
import { VenueCard } from '@/components/hosts-venues';
import { VenueFitsToggle } from '@/components/hosts-venues/VenueFits';
import { useActiveAds } from '@/hooks/useActiveAds';
import { useBottomNavSpace } from '@/hooks/useBottomNavSpace';
import { useVenuesExplore } from '@/hooks/useVenuesExplore';
import { useVenueHostTerms } from '@/hooks/useVenueHostTerms';
import type { RootStackParamList } from '@/navigation/types';
import { useTranslation } from '@/hooks/useTranslation';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { useLoadingRegion } from '@/components/Skeleton';

/** From mWeb's MUI `sm` breakpoint up (tablets, open foldables) the venues
 * sit two to a row, as the mWeb grid does; below it, one full-width card. */
const TWO_COLUMN_MIN_WIDTH = 600;
const SIDE_PADDING = spacing.screen;
const GAP = spacing.lg;

/** Venues discovery — venues in the header's selected location with a
 * server-side debounced search, filtered by the header's Super-category tiles
 * (the app-wide filter every other tab reads). Location is changed only from the
 * header. mWeb twin: /venues (VenuesPage). */
export function VenuesScreen() {
  const loadingRegion = useLoadingRegion();
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { venues, searchInput, setSearchInput, isLoading, error } = useVenuesExplore();
  // A host sees each venue's minimums on its card; for anyone else this stays empty.
  const hostTerms = useVenueHostTerms(venues.map((venue) => venue.id)).byId;
  // The venues the host may pick for a pod (they host one of the host's
  // categories) — one tap narrows the list to them. mWeb twin: VenuesPage.
  const [onlyMine, setOnlyMine] = useState(false);
  const suitable = venues.filter((venue) => hostTerms.get(venue.id)?.suits_host);
  const shown = onlyMine && suitable.length > 0 ? suitable : venues;
  const city = sharedVenueCity(shown);
  // A sponsored banner every 4 venues (server returns [] when none are booked).
  const { ads } = useActiveAds('VENUE_LIST');
  const bottomSpace = useBottomNavSpace();
  const { width } = useWindowDimensions();
  const twoColumns = width >= TWO_COLUMN_MIN_WIDTH;
  const cardWidth = twoColumns ? Math.floor((width - SIDE_PADDING * 2 - GAP) / 2) : '100%';

  return (
    <TabScreen testID="venues-screen">
      <RefreshScrollView showsVerticalScrollIndicator={false}>
        {/* A tab, not a pushed screen, since the bar carries Venues now — so the
            last venue has to clear the floating bar itself. */}
        <YStack
          gap={GAP}
          padding={GAP}
          paddingHorizontal={SIDE_PADDING}
          paddingBottom={bottomSpace}
        >
          <XStack>
            <SearchPill
              testID="venues-search"
              ariaLabel={t('mweb.venues.searchVenues')}
              placeholder={t('mweb.venues.searchVenuesByNameTypeOr')}
              value={searchInput}
              onChangeText={setSearchInput}
            />
          </XStack>
          {suitable.length > 0 ? (
            <VenueFitsToggle selected={onlyMine} onPress={() => setOnlyMine((value) => !value)} />
          ) : null}
          {isLoading ? (
            <Spinner {...loadingRegion} testID="venues-loading" color="$primary" />
          ) : null}
          {!isLoading && error ? (
            <Text role="alert" testID="venues-error" fontSize={13} color="$danger">
              {t('mweb.venues.loadFailed')}
            </Text>
          ) : null}
          {!isLoading && !error && venues.length === 0 ? (
            <EmptyState icon="storefront" title={t('mweb.venues.empty')} testID="venues-empty" />
          ) : null}
          {shown.length > 0 ? (
            <XStack
              testID="venues-heading"
              alignItems="baseline"
              justifyContent="space-between"
              gap={8}
              paddingTop={spacing.sm}
            >
              <Text role="heading" flex={1} fontSize={18} fontWeight="700" color="$color">
                {city ? t('mweb.venues.inCity', { vars: { city } }) : t('mweb.nav.venues')}
              </Text>
              <Text fontSize={13} fontWeight="600" color="$accent">
                {t('mweb.venues.venueCount', { count: shown.length })}
              </Text>
            </XStack>
          ) : null}
          <XStack testID="venues-grid" flexWrap="wrap" gap={GAP}>
            {interleaveAds(shown, ads, 4).map((entry, index) => {
              if (isAdEntry(entry)) {
                // A banner spans the whole row in either layout.
                return (
                  <YStack key={entry.key} width="100%">
                    <AdCard ad={entry.ad} variant="banner" />
                  </YStack>
                );
              }
              const venue = entry.item;
              return (
                <YStack key={venue.id} testID={`venue-cell-${venue.id}`} width={cardWidth}>
                  <RiseItem index={index}>
                    <VenueCard
                      venue={venue}
                      terms={hostTerms.get(venue.id)}
                      onOpen={() => navigation.navigate('VenueDetails', { venueId: venue.id })}
                    />
                  </RiseItem>
                </YStack>
              );
            })}
          </XStack>
        </YStack>
      </RefreshScrollView>
    </TabScreen>
  );
}
