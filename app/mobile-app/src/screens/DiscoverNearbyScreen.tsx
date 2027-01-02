import { useMemo, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { nearbyFilterDefaults, type NearbyFilterValues } from '@duncit/forms/schemas';
import { groupNearbyByPlace } from '@duncit/utils';

import { NearbyFilterSheet } from '@/components/discover-nearby/NearbyFilterSheet';
import { NearbyMapSection } from '@/components/discover-nearby/NearbyMapSection';
import { NearbyProblem } from '@/components/discover-nearby/NearbyNotice';
import { NearbyPodPanel } from '@/components/discover-nearby/NearbyPodPanel';
import { NearbyPodStrip } from '@/components/discover-nearby/NearbyPodStrip';
import type { MapLayer } from '@/components/discover-nearby/nearby-map-styles';
import { SearchingNearby } from '@/components/searching-nearby';
import { StackScreen } from '@/components/StackScreen';
import { useNearbyCentre } from '@/hooks/useNearbyCentre';
import { useNearbyPods } from '@/hooks/useNearbyPods';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { hitSlopFor } from '@/utils/hit-slop';

/**
 * Discover pods near you: a radar while it finds the member and the pods, then
 * a Google map of the live pods within the chosen distance, one pin per place.
 * A pin opens the pods there in a side panel with "View full pod"; the filter
 * sets the distance (1–25 km) and how many pods to show (0–100).
 * mWeb twin: pages/discover-nearby.
 */
export function DiscoverNearbyScreen() {
  const { t } = useTranslation();
  const { color } = useThemeColors();
  const centre = useNearbyCentre();
  const [filter, setFilter] = useState<NearbyFilterValues>(nearbyFilterDefaults);
  const [layer, setLayer] = useState<MapLayer>('theme');
  const [filterOpen, setFilterOpen] = useState(false);
  const [placeKey, setPlaceKey] = useState<string | null>(null);

  const ready = centre.status === 'ready' ? centre : null;
  const pods = useNearbyPods(ready?.centre ?? null, filter.radius_km, filter.limit);
  const places = useMemo(() => groupNearbyByPlace(pods.rows ?? []), [pods.rows]);
  const count = pods.rows?.length ?? 0;
  const radius = filter.radius_km;
  let summary: string | undefined;
  if (pods.rows) {
    summary =
      count === 1
        ? t('discoverNearby.foundOne', { vars: { radius } })
        : t('discoverNearby.foundMany', { vars: { count, radius } });
  }

  const body = () => {
    if (centre.status === 'failed') {
      return (
        <NearbyProblem
          testID="nearby-no-location"
          icon="location-off"
          title={t('discoverNearby.noLocationTitle')}
          message={t('discoverNearby.noLocation')}
          onRetry={centre.retry}
        />
      );
    }
    if (pods.unavailable) {
      return (
        <NearbyProblem
          testID="nearby-unavailable"
          icon="schedule"
          tone="info"
          title={t('discoverNearby.unavailableTitle')}
          message={t('discoverNearby.unavailable')}
        />
      );
    }
    if (pods.failed && !pods.rows) {
      return (
        <NearbyProblem
          testID="nearby-load-error"
          title={t('discoverNearby.loadErrorTitle')}
          message={t('discoverNearby.loadError')}
          onRetry={pods.refetch}
        />
      );
    }
    if (!ready || !pods.rows) {
      return (
        <YStack flex={1} justifyContent="center">
          <SearchingNearby
            testID="nearby-radar"
            title={t('discoverNearby.searching')}
            hint={t('discoverNearby.searchingHint', { vars: { radius } })}
            icon="place"
          />
        </YStack>
      );
    }
    return (
      <NearbyMapSection
        centre={ready.centre}
        city={ready.city}
        radiusKm={radius}
        places={places}
        layer={layer}
        onOpenPlace={setPlaceKey}
      />
    );
  };

  const filterLabel = t('discoverNearby.filterButton');
  return (
    <StackScreen
      title={t('discoverNearby.title')}
      testID="discover-nearby-screen"
      right={
        <XStack
          hitSlop={hitSlopFor(40)}
          testID="nearby-filter-open"
          role="button"
          aria-label={filterLabel}
          tabIndex={0}
          onPress={() => setFilterOpen(true)}
          width={40}
          height={40}
          borderRadius={20}
          alignItems="center"
          justifyContent="center"
          backgroundColor="$soft"
          pressStyle={PRESS_STYLE.control}
        >
          <MaterialIcons name="tune" size={20} color={color} />
        </XStack>
      }
    >
      {summary ? (
        <Text
          testID="nearby-summary"
          role="status"
          paddingHorizontal={spacing.screen}
          fontSize={13}
          color="$muted"
        >
          {summary}
        </Text>
      ) : null}
      <YStack flex={1} marginTop={8}>
        {body()}
      </YStack>
      {ready && pods.rows ? <NearbyPodStrip rows={pods.rows} /> : null}
      <NearbyFilterSheet
        open={filterOpen}
        values={filter}
        layer={layer}
        onLayer={setLayer}
        onClose={() => setFilterOpen(false)}
        onApply={(next) => {
          setFilter(next);
          setFilterOpen(false);
        }}
      />
      <NearbyPodPanel
        place={places.find((p) => p.key === placeKey) ?? null}
        onClose={() => setPlaceKey(null)}
      />
    </StackScreen>
  );
}
