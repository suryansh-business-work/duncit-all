import { useMemo, type MutableRefObject } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Box, Typography } from '@mui/material';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import type { HrPayrollRunStatus } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { FINANCE_PAYROLL_LINES_TABLE, type PayrollLineRow } from '../queries';
import { buildLineColumns } from './line-columns';
import { useRetryPayout } from './useRetryPayout';

const getLineId = (line: PayrollLineRow) => line.id;

interface Props {
  runId: string;
  runStatus: HrPayrollRunStatus;
  canAct: boolean;
  payoutsConfigured: boolean;
  isApprover: boolean;
  refetchRef: MutableRefObject<(() => void) | null>;
  onPayHeld: (line: PayrollLineRow) => void;
  /** After a payout was retried: re-read the run, its salaries and its history. */
  onChanged: () => void;
}

/** One run's salaries: who is paid, to which account, how much, and where each payout stands. */
export default function PayrollLinesTable({ runId, runStatus, canAct, payoutsConfigured, isApprover, refetchRef, onPayHeld, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { retryLine, retrying } = useRetryPayout(onChanged);
  // runId rides in `deps`: useApolloTableFetch's memo key does not include `options`.
  const fetchRows = useApolloTableFetch<PayrollLineRow>(
    client,
    FINANCE_PAYROLL_LINES_TABLE,
    'hrPayrollLinesTable',
    { extraVariables: { run_id: runId } },
    [runId],
  );
  const locked = retrying || !payoutsConfigured;
  const columns = useMemo(
    () => buildLineColumns({ t, runStatus, canAct, locked, isApprover, onRetry: retryLine, onPayHeld }),
    [t, runStatus, canAct, locked, isApprover, retryLine, onPayHeld],
  );

  return (
    <Box sx={{ mb: 3 }}>
      <Typography component="h2" variant="h6" sx={{ mb: 1.5 }}>
        {t('financePayroll.lines.title')}
      </Typography>
      <DuncitTable<PayrollLineRow>
        ariaLabel={t('financePayroll.lines.title')}
        tableId="finance-payroll-lines"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getLineId}
        emptyText={t('financePayroll.lines.empty')}
        defaultSort={{ field: 'employee_name', dir: 'asc' }}
        searchPlaceholder={t('financePayroll.lines.search')}
        refetchRef={refetchRef}
      />
    </Box>
  );
}
