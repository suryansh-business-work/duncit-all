import { useMemo } from 'react';
import { gql, type TypedDocumentNode } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { Chip } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamDataTypeInfo, ClickstreamRecoverable } from '@duncit/gql-types';
import type { DuncitColumn } from '@duncit/table';
import { asBytes, asCount, type Translate } from '../common/format';
import QueryState from '../common/QueryState';
import RowsTable from '../common/RowsTable';
import { CLICKSTREAM_DATA_TYPES } from './queries';
import { run } from '../common/run';

export const CLICKSTREAM_RECOVERABLE: TypedDocumentNode<{ getClickstreamStorage: { recoverable: ClickstreamRecoverable[] } }> = gql`
  query ClickstreamRecoverable {
    getClickstreamStorage {
      recoverable { data_type rows bytes }
    }
  }
`;

interface Row extends ClickstreamDataTypeInfo {
  rows: number;
  bytes: number;
}

const searchOf = (row: Row) => `${row.key} ${row.description}`;

const columns = (t: Translate): Array<DuncitColumn<Row>> => [
  { field: 'key', headerName: t('analytics.clickstream.data.type'), type: 'text', width: 170 },
  { field: 'description', headerName: t('analytics.clickstream.data.description'), type: 'text', flex: 1, minWidth: 220 },
  { field: 'retention', headerName: t('analytics.clickstream.data.retention'), type: 'text', width: 140 },
  {
    field: 'field_level',
    headerName: t('analytics.clickstream.data.fieldLevel'),
    type: 'boolean',
    width: 130,
    cellRenderer: (row) => (row.field_level ? <Chip size="small" variant="outlined" label={t('analytics.clickstream.data.fieldLevelChip')} /> : null),
  },
  { field: 'rows', headerName: t('analytics.clickstream.data.recoverableRows'), type: 'number', width: 150, cellRenderer: (row) => asCount(row.rows) },
  { field: 'bytes', headerName: t('analytics.clickstream.data.recoverableBytes'), type: 'number', width: 150, cellRenderer: (row) => asBytes(row.bytes) },
];

/** Every kind of stored data, how long it is kept, and what retention would free right now. */
export default function DataTypesTab() {
  const { t } = useTranslation();
  const types = useQuery(CLICKSTREAM_DATA_TYPES);
  const recoverable = useQuery(CLICKSTREAM_RECOVERABLE);
  const rows = useMemo<Row[]>(() => {
    const byType = new Map((recoverable.data?.getClickstreamStorage.recoverable ?? []).map((one) => [one.data_type, one]));
    return (types.data?.listClickstreamDataTypes ?? []).map((type) => ({ ...type, rows: byType.get(type.key)?.rows ?? 0, bytes: byType.get(type.key)?.bytes ?? 0 }));
  }, [types.data, recoverable.data]);
  const cols = useMemo(() => columns(t), [t]);
  return (
    <QueryState loading={types.loading && !types.data} error={types.error ?? recoverable.error} onRetry={() => run(types.refetch(), 'DataTypesTab')} testId="clickstream-data-types">
      <RowsTable tableId="clickstream-data-types" rows={rows} columns={cols} getRowId={(row) => row.key} searchOf={searchOf} ariaLabel={t('analytics.clickstream.data.tabTypes')} />
    </QueryState>
  );
}
