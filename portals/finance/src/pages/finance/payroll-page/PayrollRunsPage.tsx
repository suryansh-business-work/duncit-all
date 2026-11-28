import { useCallback, useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Box, Divider } from '@mui/material';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { FINANCE_PAYROLL_RUNS_TABLE, type PayrollRunRow } from './queries';
import { buildRunColumns } from './run-columns';
import { RUN_SCOPE_FILTERS, runScopeItems, type RunScope } from './run-scopes';

const getRunId = (row: PayrollRunRow) => row.id;

/**
 * Finance › Payroll: the monthly salary runs HR prepared. HR approves a run;
 * a Finance Manager or Super Admin then releases it here, and its salaries are
 * paid through RazorpayX on the pay date. A row opens the run.
 */
export default function PayrollRunsPage() {
  const { t, locale } = useTranslation();
  const { formatDay } = useDateFormat();
  const navigate = useNavigate();
  const client = useApolloClient();
  const tabs = useTabParam<RunScope>({ items: runScopeItems(t), fallback: 'waiting' });
  const externalFilters = useMemo(() => RUN_SCOPE_FILTERS[tabs.value], [tabs.value]);
  const fetchRows = useApolloTableFetch<PayrollRunRow>(client, FINANCE_PAYROLL_RUNS_TABLE, 'hrPayrollRunsTable');
  const columns = useMemo(() => buildRunColumns({ t, locale, formatDay }), [t, locale, formatDay]);
  const openRun = useCallback((row: PayrollRunRow) => navigate(`/payroll/${row.id}`), [navigate]);

  return (
    <Box>
      <PageHeader title={t('financePayroll.list.title')} subtitle={t('financePayroll.list.subtitle')} sx={{ mb: 3 }} />
      <DuncitTabs {...tabs} idPrefix="finance-payroll" variant="scrollable" allowScrollButtonsMobile />
      <Divider sx={{ mb: 2 }} />
      <Box {...tabPanelProps('finance-payroll', tabs.value)}>
        <DuncitTable<PayrollRunRow>
          ariaLabel={t('financePayroll.list.title')}
          tableId="finance-payroll-runs"
          columns={columns}
          fetchRows={fetchRows}
          getRowId={getRunId}
          externalFilters={externalFilters}
          onRowClick={openRun}
          emptyText={tabs.value === 'waiting' ? t('financePayroll.list.emptyWaiting') : t('financePayroll.list.empty')}
          defaultSort={{ field: 'month', dir: 'desc' }}
          searchPlaceholder={t('financePayroll.list.search')}
        />
      </Box>
    </Box>
  );
}
