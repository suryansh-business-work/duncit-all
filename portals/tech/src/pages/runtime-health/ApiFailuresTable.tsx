import { useMemo } from 'react';
import type { DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import RuntimeTable from './RuntimeTable';
import { percent, type RuntimeHealthApiFailure } from './queries';

const getRowId = (row: RuntimeHealthApiFailure) => row.operation;
const searchOf = (row: RuntimeHealthApiFailure) => row.operation;
const rateOf = (row: RuntimeHealthApiFailure) => percent(row.errorRate);

/** GraphQL operations that answered with errors, from the GraphQL Monitor. */
export default function ApiFailuresTable({ rows, version }: Readonly<{ rows: RuntimeHealthApiFailure[]; version: string }>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<RuntimeHealthApiFailure>[]>(
    () => [
      { field: 'operation', headerName: t('tech.runtimeHealth.colOperation'), flex: 1, minWidth: 220, type: 'text' },
      { field: 'errors', headerName: t('tech.runtimeHealth.colFailedRequests'), width: 150, type: 'number' },
      { field: 'requests', headerName: t('tech.runtimeHealth.colRequests'), width: 130, type: 'number' },
      { field: 'errorRate', headerName: t('tech.runtimeHealth.colErrorRate'), width: 130, type: 'number', valueGetter: rateOf },
    ],
    [t],
  );
  return (
    <RuntimeTable
      tableId="tech-runtime-api"
      title={t('tech.runtimeHealth.apiTitle')}
      subtitle={t('tech.runtimeHealth.apiSubtitle')}
      emptyText={t('tech.runtimeHealth.apiEmpty')}
      rows={rows}
      columns={columns}
      getRowId={getRowId}
      searchOf={searchOf}
      version={version}
    />
  );
}
