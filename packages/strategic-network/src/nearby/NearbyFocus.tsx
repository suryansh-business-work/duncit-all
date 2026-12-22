import type { NearbyMap } from '../types';
import NearbyMapPanel from './NearbyMapPanel';
import NearbyMatchCard from './NearbyMatchCard';
import type { useNearbyActions } from './useNearbyActions';

interface Props {
  map: NearbyMap;
  /** The table's search and filters, which the map pins follow. Unknown until the table has loaded. */
  query: object | null;
  mapShown: boolean;
  selectedId: string | null;
  /** Counted up when the rows changed, so an open match is read again. */
  version: number;
  measure: ReturnType<typeof useNearbyActions>['measure'];
  onSelect: (id: string | null) => void;
  onContact: (id: string) => void;
}

/** The map of the matches and the card of the one that is picked. Only someone who manages the list can open a contact or measure a route. */
export default function NearbyFocus({ map, query, mapShown, selectedId, version, measure, onSelect, onContact }: Readonly<Props>) {
  const manage = map.can_manage;
  return (
    <>
      {map.status === 'READY' && mapShown && query ? <NearbyMapPanel key={map.refreshed_at} map={map} query={query} selectedId={selectedId} onSelect={onSelect} /> : null}
      {selectedId ? (
        <NearbyMatchCard
          key={`${selectedId}|${version}`}
          anchorId={map.anchor.id}
          recordId={selectedId}
          onContact={manage ? onContact : undefined}
          onMeasure={manage ? measure : undefined}
          onClear={() => onSelect(null)}
        />
      ) : null}
    </>
  );
}
