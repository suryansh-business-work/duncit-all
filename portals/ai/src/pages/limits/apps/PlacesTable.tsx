import { useMemo } from 'react';
import { DuncitTable, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import type { Allowance } from '../queries';
import { allowanceColumns } from '../shared/columns';
import type { LimitActions } from '../shared/useLimitActions';

interface Props {
  tableId: string;
  label: string;
  rows: readonly Allowance[];
  actions: LimitActions;
}

const getRowId = (row: Allowance) => row.id;
const searchOf = (row: Allowance) => `${row.name} ${row.key}`;

/** The AI budgets of some channels or apps, with the same actions a person's row has. */
export default function PlacesTable({ tableId, label, rows, actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<Allowance>[]>(
    () => [{ field: 'name', headerName: t('ai.limits.apps.name'), flex: 1, minWidth: 180, type: 'text', valueGetter: (row) => row.name }, ...allowanceColumns(t, actions)],
    [actions, t]
  );
  const fetchRows = useMemo(() => clientTableFetch(rows, searchOf, columns), [rows, columns]);
  return (
    <DuncitTable<Allowance>
      ariaLabel={label}
      tableId={tableId}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('ai.limits.apps.empty')}
      searchPlaceholder={t('ai.limits.apps.search')}
    />
  );
}
