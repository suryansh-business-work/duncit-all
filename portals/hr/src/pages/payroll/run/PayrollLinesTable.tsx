import { useMemo, type MutableRefObject } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { HR_PAYROLL_LINES_TABLE, type PayrollLineRow } from '../queries';
import { getLineColumns } from './line-columns';

interface Props {
  runId: string;
  onOpen: (line: PayrollLineRow) => void;
  /** Filled with the grid's reload, for a recompute that changes every salary. */
  refetchRef: MutableRefObject<(() => void) | null>;
  /** Filled with the grid's one-row replace, for a change to a single salary. */
  updateRowRef: MutableRefObject<((row: PayrollLineRow) => void) | null>;
}

const getRowId = (row: PayrollLineRow) => row.id;

/** One run's salaries; a row opens its breakdown. Search, sort and filters run on the server. */
export default function PayrollLinesTable({ runId, onOpen, refetchRef, updateRowRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<PayrollLineRow>(client, HR_PAYROLL_LINES_TABLE, 'hrPayrollLinesTable', { extraVariables: { run_id: runId } }, [runId]);
  const columns = useMemo(() => getLineColumns(t), [t]);
  return (
    <DuncitTable<PayrollLineRow>
      ariaLabel={t('hrOps.payroll.linesTitle')}
      tableId={`hr-payroll-lines-${runId}`}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      onRowClick={onOpen}
      emptyText={t('hrOps.payroll.linesEmpty')}
      defaultSort={{ field: 'employee_name', dir: 'asc' }}
      searchPlaceholder={t('hrOps.payroll.linesSearch')}
      refetchRef={refetchRef}
      updateRowRef={updateRowRef}
    />
  );
}
