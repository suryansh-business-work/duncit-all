import { useCallback, useMemo, useState } from 'react';
import { fireAndForget, logs } from '@duncit/logs';
import { STRATEGIC_TYPES, type TableFilterValue } from '@duncit/utils';

import { useServerList, type ListSort } from '@/components/list-controls';
import type { TableQueryInput } from '@/generated/graphql/graphql';
import {
  CrmAppStrategicMapNetworkDocument,
  CrmAppStrategicResultsTableDocument,
} from '@/graphql/strategic';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { useDebouncedValue } from '@/screens/lead/tabs/TabsBDebounce';
import { gqlRequest } from '@/services/graphql.client';
import { strategicResultColumns, strategicResultFields } from './resultFields';
import type { StrategicResult, StrategicType } from './strategicTypes';

const SCOPE = 'crm-app/useStrategicResults';
const TABLE = 'strategicResultsTable';
const BEST_FIRST: ListSort = { field: 'compatibility_score', dir: 'desc' };

/**
 * The partners around one centre, as a list and on the map: one search, one set
 * of filters, so both always hold the same matches. `jobId` keeps to what one
 * research found.
 */
export function useStrategicResults(anchor: { id: string; name: string }, jobId: string | null) {
  const { t } = useTranslation();
  const [types, setTypes] = useState<readonly StrategicType[]>(STRATEGIC_TYPES);
  const scope = { anchor_id: anchor.id, job_id: jobId };
  const pinned = useMemo<readonly TableFilterValue[]>(
    () => [{ field: 'entity_type', op: 'in', values: [...types] }],
    [types],
  );
  const fetchRows = useCallback(
    async (query: TableQueryInput) => {
      const answer = await gqlRequest(CrmAppStrategicResultsTableDocument, {
        anchor_id: anchor.id,
        job_id: jobId,
        query,
      });
      return answer[TABLE];
    },
    [anchor.id, jobId],
  );
  const fields = useMemo(() => strategicResultFields(t), [t]);
  const columns = useMemo(() => strategicResultColumns(t), [t]);
  const list = useServerList<StrategicResult>({
    id: 'crm.strategic-network',
    label: t('strategic.results.title', { vars: { name: anchor.name } }),
    table: TABLE,
    fetchRows,
    columns,
    defaultSort: BEST_FIRST,
    pinned,
    scope: SCOPE,
  });

  // The map asks for every match of the list's search and filters, once typing pauses.
  const { search, filters } = list.controls.toQuery(1, 1, pinned);
  const filter = JSON.parse(useDebouncedValue(JSON.stringify({ search, filters }))) as Pick<
    TableQueryInput,
    'search' | 'filters'
  >;
  const map = useGqlQuery(CrmAppStrategicMapNetworkDocument, { ...scope, query: filter });

  const { reload: reloadList } = list;
  const { refetch: reloadMap } = map;
  const reload = useCallback(() => {
    reloadList();
    fireAndForget(reloadMap(), logs.crmApp, SCOPE, 'reloadMap');
  }, [reloadList, reloadMap]);

  /** Hosts, venues and communities on or off; the last one on stays on. */
  const toggleType = (type: StrategicType) => {
    const next = STRATEGIC_TYPES.filter((other) =>
      other === type ? !types.includes(type) : types.includes(other),
    );
    if (next.length > 0) setTypes(next);
  };

  return {
    list,
    fields,
    types,
    toggleType,
    network: map.data?.strategicMapNetwork ?? null,
    /** The same matches as a report asks for them. */
    reportScope: { ...scope, query: { search, filters } },
    /** The list's own file tools, with the centre its table needs. */
    source: {
      ...list.source,
      table: { name: TABLE, variables: { ...list.source.table?.variables, ...scope } },
    },
    reload,
  };
}

export type StrategicResults = ReturnType<typeof useStrategicResults>;
