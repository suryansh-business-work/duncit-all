import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Skeleton } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useTranslation } from '@duncit/shell';
import { createLogger } from '@duncit/logs';
import { useMapsApi, type GMap, type MapsApi } from '@duncit/location';
import type { LiveUsersLocationRow } from './documents';
import { boundsOf, cityCircles } from './cityCircles';

/** Room around the circles when the map fits them, in px. */
const FIT_PADDING = 24;

const LOGGER = createLogger('portal');
const logMapFailure = (error: unknown) => LOGGER.warn('live-users', 'maps.load', { error });

function CityMap({ maps, rows }: Readonly<{ maps: MapsApi; rows: readonly LiveUsersLocationRow[] }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [map, setMap] = useState<GMap | null>(null);
  // The map is made once per box, on the largest city; later readings only redraw the circles.
  const opening = useRef(cityCircles(rows)[0]?.center);
  // Refit only when the set of cities changes, so a re-read every few seconds never undoes the reader's zoom.
  const fitted = useRef('');

  useEffect(() => {
    if (!box) return;
    setMap(new maps.Map(box, { center: opening.current, zoom: 5, disableDefaultUI: true, zoomControl: true, clickableIcons: false }));
  }, [maps, box]);

  const accent = theme.palette.primary.main;
  useEffect(() => {
    if (!map) return undefined;
    const circles = cityCircles(rows);
    const drawn = circles.map(
      (circle) =>
        new maps.Circle({ map, center: circle.center, radius: circle.radius, strokeColor: accent, strokeOpacity: 0.9, strokeWeight: 1, fillColor: accent, fillOpacity: 0.25, clickable: false })
    );
    const cities = circles.map((circle) => circle.key).join('|');
    if (circles.length && cities !== fitted.current) {
      map.fitBounds(boundsOf(circles), FIT_PADDING);
      fitted.current = cities;
    }
    return () => drawn.forEach((circle) => circle.setMap(null));
  }, [map, maps, rows, accent]);

  return <Box ref={setBox} role="img" aria-label={t('admin.liveUsers.map.label')} sx={{ position: 'absolute', inset: 0 }} data-testid="live-map-canvas" />;
}

/** Members by city on a Google map: one circle per city, its area following the members. */
export default function LocationMap({ rows }: Readonly<{ rows: readonly LiveUsersLocationRow[] }>) {
  const { t } = useTranslation();
  const state = useMapsApi(logMapFailure);
  const placed = cityCircles(rows).length > 0;

  let body;
  if (state.kind === 'loading') body = <Skeleton variant="rectangular" sx={{ position: 'absolute', inset: 0, height: 'auto' }} />;
  else if (state.kind === 'no-key') body = <Alert severity="info" data-testid="live-map-no-key">{t('admin.liveUsers.map.noKey')}</Alert>;
  else if (state.kind === 'failed') body = <Alert severity="warning" data-testid="live-map-failed">{t('admin.liveUsers.map.failed')}</Alert>;
  else if (placed) body = <CityMap maps={state.maps} rows={rows} />;
  else body = <Alert severity="info" data-testid="live-map-empty">{t('admin.liveUsers.map.empty')}</Alert>;

  return (
    <Box sx={{ position: 'relative', height: '100%', minHeight: (theme) => theme.spacing(30), borderRadius: 1, overflow: 'hidden' }} data-testid="live-map">
      {body}
    </Box>
  );
}
