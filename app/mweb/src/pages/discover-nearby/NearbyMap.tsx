import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Box, useTheme } from '@mui/material';
import type { NearbyPlace } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import type { GMap, LatLngLiteral, MapsApi } from './googleMaps';
import { mapStylesFor, type MapLayer } from './mapStyles';
import { createPinLayer, type PinFrame } from './pinLayer';
import NearbyPin, { YouAreHere } from './NearbyPin';
import type { NearbyPodData } from './queries';

/** Room around the radius circle when the map fits it, in px. */
const FIT_PADDING = 24;

interface Props {
  maps: MapsApi;
  centre: LatLngLiteral;
  radiusKm: number;
  places: NearbyPlace<NearbyPodData>[];
  layer: MapLayer;
  selectedKey?: string;
  onOpenPlace: (place: NearbyPlace<NearbyPodData>) => void;
}

/**
 * The Google map: the radius as a circle in the theme accent, fitted to the
 * screen; "you are here"; one pin per place. Map colours follow the theme and
 * the picked layer (mapStyles), so a theme change repaints the map too.
 */
export default function NearbyMap({ maps, centre, radiusKm, places, layer, selectedKey, onOpenPlace }: Readonly<Props>) {
  const theme = useTheme();
  const { t } = useTranslation();
  // A callback ref, so the map is made once the box is in the page rather than guessing it already is.
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [map, setMap] = useState<GMap | null>(null);
  const [frame, setFrame] = useState<PinFrame | null>(null);
  // The map is made once per Maps API, at the first centre; later moves are the circle effect's fit.
  const firstCentre = useRef(centre);

  useEffect(() => {
    if (!box) return;
    const created = new maps.Map(box, {
      center: firstCentre.current,
      zoom: 13,
      disableDefaultUI: true,
      zoomControl: true,
      clickableIcons: false,
      gestureHandling: 'greedy',
    });
    const pins = createPinLayer(maps, setFrame);
    pins.setMap(created);
    setMap(created);
    return () => pins.setMap(null);
  }, [maps, box]);

  useEffect(() => {
    map?.setOptions({ styles: mapStylesFor(layer, theme.palette) });
  }, [map, layer, theme.palette]);

  const accent = theme.palette.primary.main;
  useEffect(() => {
    if (!map) return;
    const circle = new maps.Circle({
      map,
      center: centre,
      radius: radiusKm * 1000,
      strokeColor: accent,
      strokeOpacity: 0.8,
      strokeWeight: 1.5,
      fillColor: accent,
      fillOpacity: 0.08,
      clickable: false,
    });
    map.fitBounds(circle.getBounds(), FIT_PADDING);
    return () => circle.setMap(null);
  }, [map, maps, centre, radiusKm, accent]);

  const shield = useCallback(
    (element: HTMLElement) => maps.OverlayView.preventMapHitsAndGesturesFrom?.(element),
    [maps],
  );

  const here = frame?.project(centre);
  return (
    <Box ref={setBox} data-testid="nearby-map" sx={{ position: 'absolute', inset: 0 }}>
      {frame &&
        createPortal(
          <>
            {here && <YouAreHere x={here.x} y={here.y} label={t('discoverNearby.youAreHere')} />}
            {places.map((place, index) => {
              const at = frame.project(place);
              if (!at) return null;
              const [first] = place.pods;
              const distance = String(place.distance_km);
              const label =
                place.pods.length > 1
                  ? t('discoverNearby.pinMany', { vars: { count: place.pods.length, distance } })
                  : t('discoverNearby.pinOne', { vars: { title: first.pod_title, distance } });
              return (
                <NearbyPin
                  key={place.key}
                  x={at.x}
                  y={at.y}
                  count={place.pods.length}
                  label={label}
                  index={index}
                  selected={place.key === selectedKey}
                  onOpen={() => onOpenPlace(place)}
                  shield={shield}
                />
              );
            })}
          </>,
          frame.pane,
        )}
    </Box>
  );
}
