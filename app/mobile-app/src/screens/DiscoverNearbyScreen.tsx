import { useMemo, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { nearbyFilterDefaults, type NearbyFilterValues } from '@duncit/forms/schemas';
import { groupNearbyByPlace } from '@duncit/utils';

import { NearbyFilterSheet } from '@/components/discover-nearby/NearbyFilterSheet';
import { NearbyMapSection } from '@/components/discover-nearby/NearbyMapSection';
import { NearbyProblem } from '@/components/discover-nearby/NearbyNotice';
import { NearbyPodPanel } from '@/components/discover-nearby/NearbyPodPanel';
import { MAP_LAYERS, type MapLayer } from '@/components/discover-nearby/nearby-map-styles';
import { PillTabs, type PillTab } from '@/components/PillTabs';
import { SearchingNearby } from '@/components/searching-nearby';
import { StackScreen } from '@/components/StackScreen';
import { useNearbyCentre } from '@/hooks/useNearbyCentre';
import { useNearbyPods } from '@/hooks/useNearbyPods';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

const LAYER_TABS: readonly PillTab<MapLayer>[] = MAP_LAYERS.map((key) => ({
  key,
  labelKey: `discoverNearby.layer.${key}`,
}));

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
          message={t('discoverNearby.noLocation')}
          onRetry={centre.retry}
        />
      );
    }
    if (pods.failed && !pods.rows) {
      return (
        <NearbyProblem
          testID="nearby-load-error"
          message={t('discoverNearby.loadError')}
          onRetry={pods.refetch}
        />
      );
    }
    if (!ready || !pods.rows) {
      return (
        <SearchingNearby
          testID="nearby-radar"
          title={t('discoverNearby.searching')}
          hint={t('discoverNearby.searchingHint', { vars: { radius } })}
          icon="place"
        />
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
          paddingHorizontal={16}
          fontSize={13}
          color="$muted"
        >
          {summary}
        </Text>
      ) : null}
      <PillTabs
        tabs={LAYER_TABS}
        value={layer}
        onChange={setLayer}
        ariaLabel={t('discoverNearby.layer.label')}
        testIDPrefix="nearby-layer"
      />
      <YStack flex={1} marginTop={12}>
        {body()}
      </YStack>
      <NearbyFilterSheet
        open={filterOpen}
        values={filter}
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
