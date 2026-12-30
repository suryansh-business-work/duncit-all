import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { nearbyShade } from '@duncit/utils';
import { useTranslation } from '../i18n';
import { useBandColors } from '../readiness/useBandColors';
import NetworkMap from '../map/NetworkMap';
import type { MapNetwork, NearbyMap, NearbyPins } from '../types';
import { NEARBY_MAP_PINS } from './nearbyQueries';

interface Props {
  map: NearbyMap;
  /** The table's search and filters, so both show the same matches. */
  query: object;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/** The address searched around, its radius, and everybody the table lists, as pins. */
export default function NearbyMapPanel({ map, query, selectedId, onSelect }: Readonly<Props>) {
  const { t } = useTranslation();
  const { anchor, centre, radius_km, types, area } = map;
  const colors = useBandColors();
  const { data } = useQuery<{ strategicNearbyMapPins: NearbyPins }>(NEARBY_MAP_PINS, { variables: { anchor_id: anchor.id, query }, fetchPolicy: 'cache-and-network' });
  const found = data?.strategicNearbyMapPins;
  const network = useMemo<MapNetwork | undefined>(
    () =>
      found && {
        nodes: found.pins.map(({ record_id, distance_km, ...pin }) => ({ distance_km, entity: { ...pin, id: record_id, location_precision: null } })),
        total: found.total,
        unplaced: 0,
        truncated: found.pins.length < found.total,
      },
    [found]
  );
  return (
    <NetworkMap
      anchor={{ name: anchor.name, lat: centre?.lat, lng: centre?.lng }}
      network={network}
      radiusKm={radius_km}
      areaColor={area ? nearbyShade(area.level, colors) : undefined}
      selectedId={selectedId}
      onSelect={onSelect}
      types={types}
      centreLabel={t('strategic.nearby.centrePin')}
    />
  );
}
