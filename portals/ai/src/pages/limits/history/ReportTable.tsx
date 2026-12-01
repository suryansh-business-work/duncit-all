import { useMemo } from 'react';
import { DuncitTable, clientTableFetch, dateColumn, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import { aiTokens, aiUsd } from '@duncit/utils';
import type { UsageRow } from '../queries';
import { NameCell } from '../shared/columns';

const getRowId = (row: UsageRow) => row.key || '-';
const searchOf = (row: UsageRow) => `${row.name} ${row.detail} ${row.key}`;

interface Props {
  tableId: string;
  label: string;
  rows: readonly UsageRow[];
}

/** One roll-up of the history: cost, calls, tokens and refusals per person, app, device, feature or model. */
export default function ReportTable({ tableId, label, rows }: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<UsageRow>[]>(
    () => [
      {
        field: 'name',
        headerName: t('ai.limits.history.name'),
        flex: 1,
        minWidth: 200,
        type: 'text',
        cellRenderer: (row) => <NameCell name={row.name || t('ai.limits.notRecorded')} detail={row.detail} />,
        valueGetter: (row) => row.name,
      },
      { field: 'cost_usd', headerName: t('ai.limits.history.cost'), width: 130, type: 'number', valueGetter: (row) => aiUsd(row.cost_usd) },
      { field: 'calls', headerName: t('ai.limits.people.calls'), width: 110, type: 'number', valueGetter: (row) => aiTokens(row.calls) },
      { field: 'total_tokens', headerName: t('ai.limits.people.tokens'), width: 140, type: 'number', valueGetter: (row) => aiTokens(row.total_tokens) },
      { field: 'skipped_calls', headerName: t('ai.limits.people.refused'), width: 110, type: 'number', valueGetter: (row) => aiTokens(row.skipped_calls) },
      dateColumn<UsageRow>({ field: 'last_at', headerName: t('ai.limits.people.lastUsed'), width: 165, hide: false }),
    ],
    [t]
  );
  const fetchRows = useMemo(() => clientTableFetch(rows, searchOf, columns), [rows, columns]);
  return (
    <DuncitTable<UsageRow>
      ariaLabel={label}
      tableId={tableId}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('ai.limits.history.empty')}
      defaultSort={{ field: 'cost_usd', dir: 'desc' }}
      searchPlaceholder={t('ai.limits.history.search')}
    />
  );
}
