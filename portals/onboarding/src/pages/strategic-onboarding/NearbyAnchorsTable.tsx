import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useStrategicTranslation } from '@duncit/strategic-network';
import type { StrategicType } from '@duncit/gql-types';
import { STRATEGIC_TYPE_TAB_KEY } from '@duncit/utils';
import { nearbyAnchorColumns } from './nearbyAnchorColumns';
import { NEARBY_ANCHORS_TABLE, type NearbyAnchorRow } from './queries';
import { SEARCH_KEY } from './tabs';

const rowId = (row: NearbyAnchorRow) => row.record.id;

interface Props {
  type: StrategicType;
  onOpen: (id: string) => void;
}

/** The onboarded hosts, venues or communities, each with the nearby list it has. */
export default function NearbyAnchorsTable({ type, onOpen }: Readonly<Props>) {
  const { t } = useStrategicTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<NearbyAnchorRow>(client, NEARBY_ANCHORS_TABLE, 'strategicNearbyAnchorsTable', { extraVariables: { type } }, [type]);
  const columns = useMemo(() => nearbyAnchorColumns(t, onOpen), [t, onOpen]);
  return (
    <DuncitTable<NearbyAnchorRow>
      tableId={`onboarding.strategic-nearby.${type}`}
      ariaLabel={t(STRATEGIC_TYPE_TAB_KEY[type])}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={rowId}
      onRowClick={(row) => onOpen(row.record.id)}
      emptyText={t('strategic.anchors.empty')}
      searchPlaceholder={t(SEARCH_KEY[type])}
      defaultSort={{ field: 'name', dir: 'asc' }}
    />
  );
}
