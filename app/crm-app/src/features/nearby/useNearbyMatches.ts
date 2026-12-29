import { useCallback, useEffect, useMemo, useRef } from 'react';
import { fireAndForget, logs } from '@duncit/logs';
import { nearbyViewFilters, type NearbyView } from '@duncit/utils';

import { useServerList, type ListSort } from '@/components/list-controls';
import type { MapNetwork } from '@/features/strategic/strategicTypes';
import type { TableQueryInput } from '@/generated/graphql/graphql';
import {
  CrmAppNearbyMapPinsDocument,
  CrmAppNearbyMatchesTableDocument,
} from '@/graphql/strategicNearby';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { useDebouncedValue } from '@/screens/lead/tabs/TabsBDebounce';
import { gqlRequest } from '@/services/graphql.client';
import { nearbyColumns, nearbyFields } from './nearbyFields';
import type { NearbyMap, NearbyMatch } from './nearbyTypes';

const SCOPE = 'crm-app/useNearbyMatches';
const TABLE = 'strategicNearbyMatchesTable';
const NEAREST_FIRST: ListSort = { field: 'distance_km', dir: 'asc' };

/**
 * Everybody on one nearby list, as a list and on the map: one search, one set
 * of filters, so both always hold the same matches. The pins are read only
 * while the map is shown.
 */
export function useNearbyMatches(map: NearbyMap, mapShown: boolean, view: NearbyView) {
  const { t } = useTranslation();
  const { crm_statuses, categories, refreshed_at } = map;
  const anchorId = map.anchor.id;
  const fetchRows = useCallback(
    async (query: TableQueryInput) => {
      const answer = await gqlRequest(CrmAppNearbyMatchesTableDocument, {
        anchor_id: anchorId,
        query,
      });
      return answer[TABLE];
    },
    [anchorId],
  );
  const fields = useMemo(
    () => nearbyFields(t, { crm_statuses, categories }),
    [t, crm_statuses, categories],
  );
  const columns = useMemo(() => nearbyColumns(t, fields), [t, fields]);
  const shown = useMemo(() => nearbyViewFilters(view), [view]);
  const list = useServerList<NearbyMatch>({
    id: 'crm.nearby',
    label: t('strategic.nearby.title'),
    table: TABLE,
    fetchRows,
    columns,
    defaultSort: NEAREST_FIRST,
    pinned: shown,
    scope: SCOPE,
  });

  // The map and a report ask for every match of the list's search, filters and kind, once typing pauses.
  const { search, filters } = list.controls.toQuery(1, 1, shown);
  const query = JSON.parse(useDebouncedValue(JSON.stringify({ search, filters }))) as Pick<
    TableQueryInput,
    'search' | 'filters'
  >;
  const pins = useGqlQuery(
    CrmAppNearbyMapPinsDocument,
    { anchor_id: anchorId, query },
    { skip: !mapShown },
  );
  const found = pins.data?.strategicNearbyMapPins;
  const network = useMemo<MapNetwork | null>(
    () =>
      found
        ? {
            nodes: found.pins.map(({ record_id, distance_km, ...pin }) => ({
              distance_km,
              entity: { ...pin, id: record_id, location_precision: null },
            })),
            total: found.total,
            unplaced: 0,
            truncated: found.pins.length < found.total,
          }
        : null,
    [found],
  );

  const { reload: reloadList } = list;
  const { refetch: reloadPins } = pins;
  const reload = useCallback(() => {
    reloadList();
    if (mapShown) fireAndForget(reloadPins(), logs.crmApp, SCOPE, 'reloadPins');
  }, [reloadList, reloadPins, mapShown]);

  // The list was made again: the same search and filters, on the new rows.
  const made = useRef(refreshed_at);
  useEffect(() => {
    if (made.current === refreshed_at) return;
    made.current = refreshed_at;
    reload();
  }, [refreshed_at, reload]);

  return {
    list,
    fields,
    network,
    /** Why the map has no pins yet. */
    pinsError: pins.error,
    /** The same matches as a report asks for them. */
    reportScope: { anchor_id: anchorId, query: { search, filters } },
    /** The list's own file tools, with the centre its table needs. */
    source: {
      ...list.source,
      table: {
        name: TABLE,
        variables: { ...list.source.table?.variables, anchor_id: anchorId },
      },
    },
    reload,
  };
}

export type NearbyMatches = ReturnType<typeof useNearbyMatches>;
