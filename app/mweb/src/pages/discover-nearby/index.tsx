import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Box, Stack } from '@mui/material';
import PlaceIcon from '@mui/icons-material/Place';
import { groupNearbyByPlace, type NearbyPlace } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';
import SearchingNearby from '../../components/searching-nearby/SearchingNearby';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import { useAppLocation } from '../../app/AppLocationContext';
import { useTranslation } from '../../i18n/useTranslation';
import { NearbyFilterForm, nearbyFilterDefaults, type NearbyFilterValues } from './nearby-filter-form';
import { NEARBY_PODS, type NearbyPodData, type NearbyPodsData } from './queries';
import { useNearbyMaps } from './useNearbyMaps';
import { useNearbyCentre } from './useNearbyCentre';
import type { MapLayer } from './mapStyles';
import NearbyMap from './NearbyMap';
import NearbyToolbar from './NearbyToolbar';
import NearbyPodDrawer from './NearbyPodDrawer';
import { NearbyBanner, NearbyProblem } from './NearbyNotice';

/** The app header above and the bottom nav below — the same room Explore's full-height page takes. */
const PAGE_HEIGHT = 'calc(100dvh - 64px - 56px - env(safe-area-inset-bottom))';

/**
 * Discover pods near you: a radar while it finds the member and the pods, then
 * a Google map of the live pods within the chosen distance, one pin per place.
 * A pin opens the pods there in a side drawer with "View full pod". The filter
 * sets the distance (1–25 km) and how many pods to show (0–100).
 * Native twin: app/discover-nearby.
 */
export default function DiscoverNearbyPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { locationId } = useAppLocation();
  const maps = useNearbyMaps();
  const centre = useNearbyCentre(maps.maps, locationId);
  const [filter, setFilter] = useState<NearbyFilterValues>(nearbyFilterDefaults);
  const [layer, setLayer] = useState<MapLayer>('theme');
  const [filterOpen, setFilterOpen] = useState(false);
  const [place, setPlace] = useState<NearbyPlace<NearbyPodData> | null>(null);

  const ready = centre.status === 'ready' ? centre : null;
  const { data, loading, error, refetch } = useQuery<NearbyPodsData>(NEARBY_PODS, {
    variables: { input: { lat: ready?.centre.lat ?? 0, lng: ready?.centre.lng ?? 0, ...filter } },
    skip: !ready,
    fetchPolicy: 'cache-and-network',
  });
  const places = useMemo(() => groupNearbyByPlace(data?.nearbyPods ?? []), [data]);
  const count = data?.nearbyPods.length ?? 0;
  const radius = filter.radius_km;

  let summary: string | undefined;
  if (data) {
    summary =
      count === 1
        ? t('discoverNearby.foundOne', { vars: { radius } })
        : t('discoverNearby.foundMany', { vars: { count, radius } });
  }

  const body = () => {
    if (maps.failed) return <NearbyProblem testId="nearby-map-error" message={t('discoverNearby.mapError')} onRetry={maps.retry} />;
    if (centre.status === 'failed') {
      return <NearbyProblem testId="nearby-no-location" message={t('discoverNearby.noLocation')} onRetry={centre.retry} />;
    }
    if (error && !data) {
      return <NearbyProblem testId="nearby-load-error" message={t('discoverNearby.loadError')} onRetry={() => fireAndForget(refetch(), logs.mWeb, 'discoverNearby', 'refetch')} />;
    }
    if (!maps.maps || !ready || (loading && !data)) {
      return (
        <SearchingNearby
          testId="nearby-radar"
          title={t('discoverNearby.searching')}
          hint={t('discoverNearby.searchingHint', { vars: { radius } })}
          icon={<PlaceIcon />}
        />
      );
    }
    return (
      <>
        <NearbyMap
          maps={maps.maps}
          centre={ready.centre}
          radiusKm={radius}
          places={places}
          layer={layer}
          selectedKey={place?.key}
          onOpenPlace={setPlace}
        />
        {count === 0 && <NearbyBanner testId="nearby-empty" message={t('discoverNearby.empty', { vars: { radius } })} />}
        {count > 0 && ready.city && (
          <NearbyBanner testId="nearby-city-fallback" message={t('discoverNearby.cityFallback', { vars: { city: ready.city } })} />
        )}
      </>
    );
  };

  return (
    <Stack data-testid="discover-nearby-page" sx={{ height: PAGE_HEIGHT, overflow: 'hidden' }}>
      <NearbyToolbar
        summary={summary}
        layer={layer}
        onLayer={setLayer}
        onBack={() => navigate(-1)}
        onFilter={() => setFilterOpen(true)}
      />
      <Box sx={{ position: 'relative', flex: 1, minHeight: 0 }}>{body()}</Box>
      <ResponsiveDialog
        testId="nearby-filter-dialog"
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title={t('discoverNearby.filter.title')}
        maxWidth="xs"
      >
        <NearbyFilterForm
          values={filter}
          onApply={(next) => {
            setFilter(next);
            setFilterOpen(false);
          }}
        />
      </ResponsiveDialog>
      <NearbyPodDrawer place={place} onClose={() => setPlace(null)} />
    </Stack>
  );
}
