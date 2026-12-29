import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Box } from '@mui/material';
import ZoomOutMapIcon from '@mui/icons-material/ZoomOutMap';
import { DuncitButton } from '@duncit/buttons';
import { followMap, type GMap, type MapsApi, type PinFrame } from '@duncit/location';
import { strategicBounds, type StrategicPoint } from '@duncit/utils';
import { useTranslation } from '../i18n';
import type { MapAnchor, MapNode } from '../types';
import { ANCHOR_COLOR } from './mapColors';
import PinBoard from './PinBoard';

/** Room around the pins when the map fits them, in px. */
const FIT_PADDING = 48;
const METRES = 1000;

interface Props {
  maps: MapsApi;
  anchor: MapAnchor;
  /** What the star at the centre is, in words. */
  centreLabel: string;
  centre: StrategicPoint;
  nodes: readonly MapNode[];
  radiusKm: number | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Fills the radius circle instead of the centre's colour. */
  areaColor?: string;
}

/** The map itself: the centre, the radius circle, and one layer React draws every pin into. */
export default function MapCanvas({ maps, anchor, centreLabel, centre, nodes, radiusKm, selectedId, onSelect, areaColor }: Readonly<Props>) {
  const { t } = useTranslation();
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [map, setMap] = useState<GMap | null>(null);
  const [frame, setFrame] = useState<PinFrame | null>(null);
  // The map is made once per box, where the first centre is; a later centre is reached by fitting.
  const opening = useRef(centre);

  useEffect(() => {
    if (!box) return;
    setMap(new maps.Map(box, { center: opening.current, zoom: 13, disableDefaultUI: true, zoomControl: true, clickableIcons: false }));
  }, [maps, box]);

  useEffect(() => (map ? followMap(maps, map, setFrame) : undefined), [map, maps]);

  const { lat, lng } = centre;
  useEffect(() => {
    if (!map || radiusKm === null) return undefined;
    const circle = new maps.Circle({
      map,
      center: { lat, lng },
      radius: radiusKm * METRES,
      strokeColor: ANCHOR_COLOR,
      strokeOpacity: 0.8,
      strokeWeight: 1,
      fillColor: areaColor ?? ANCHOR_COLOR,
      fillOpacity: areaColor ? 0.22 : 0.06,
      clickable: false,
    });
    return () => circle.setMap(null);
  }, [map, maps, lat, lng, radiusKm, areaColor]);

  const points = useMemo(() => nodes.flatMap(({ entity }) => (typeof entity.lat === 'number' && typeof entity.lng === 'number' ? [{ lat: entity.lat, lng: entity.lng }] : [])), [nodes]);
  const fit = useCallback(() => map?.fitBounds(strategicBounds([{ lat, lng }, ...points], radiusKm ?? 0), FIT_PADDING), [map, lat, lng, points, radiusKm]);
  // Fits again only when what is shown changes, never under the reader's own zoom.
  const shown = [lat, lng, radiusKm, ...points.map((point) => `${point.lat},${point.lng}`)].join('|');
  const fitted = useRef('');
  useEffect(() => {
    if (!map || fitted.current === shown) return;
    fitted.current = shown;
    fit();
  }, [map, shown, fit]);

  const zoomTo = (wanted: StrategicPoint[]) => map?.fitBounds(strategicBounds(wanted), FIT_PADDING);

  return (
    <>
      <Box ref={setBox} role="region" aria-label={t('strategic.map.label', { vars: { name: anchor.name } })} sx={{ position: 'absolute', inset: 0 }} data-testid="strategic-map-canvas" />
      {frame ? createPortal(<PinBoard frame={frame} anchor={anchor} centreLabel={centreLabel} nodes={nodes} selectedId={selectedId} onSelect={onSelect} onZoomTo={zoomTo} />, frame.pane) : null}
      <DuncitButton size="small" variant="contained" startIcon={<ZoomOutMapIcon />} onClick={fit} data-testid="strategic-map-fit" sx={{ position: 'absolute', top: 1, left: 1, m: 1 }}>
        {t('strategic.map.fit')}
      </DuncitButton>
    </>
  );
}
