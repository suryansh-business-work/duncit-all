import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useApolloClient, useMutation } from '@apollo/client/react';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { formatDay, useTranslation } from '@duncit/app-settings';
import { monthKeyOf } from '@duncit/utils';
import { useHrWrite } from '../../../lib/useHrWrite';
import FormDialog from '../../employees/profile/dialogs/FormDialog';
import { CREATE_HR_PAYROLL_RUN, HR_PAYROLL_RUNS_TABLE, type PayrollRunRow } from '../queries';
import { PreparePayrollForm, type PreparePayrollValues } from './prepare-payroll-form';
import { getRunColumns } from './run-columns';

const getRowId = (row: PayrollRunRow) => row.id;

/** Every payroll run, newest month first; a row opens the run. "Prepare payroll" makes a month's run and opens it. */
export default function PayrollRunsPanel() {
  const { t, locale } = useTranslation();
  const navigate = useNavigate();
  const client = useApolloClient();
  const write = useHrWrite();
  const [preparing, setPreparing] = useState(false);
  const [create] = useMutation(CREATE_HR_PAYROLL_RUN);
  const fetchRows = useApolloTableFetch<PayrollRunRow>(client, HR_PAYROLL_RUNS_TABLE, 'hrPayrollRunsTable');
  const columns = useMemo(() => getRunColumns(t, locale, formatDay), [t, locale]);

  const prepare = async (values: PreparePayrollValues) => {
    const run = await write('createHrPayrollRun', async () => (await create({ variables: values })).data?.createHrPayrollRun, 'hrOps.payroll.prepare.done');
    if (run) navigate(`/payroll/${run.id}`);
    return run !== null;
  };

  return (
    <>
      <DuncitTable<PayrollRunRow>
        ariaLabel={t('hrOps.payroll.runsTitle')}
        tableId="hr-payroll-runs"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={(row) => navigate(`/payroll/${row.id}`)}
        emptyText={t('hrOps.payroll.runsEmpty')}
        defaultSort={{ field: 'month', dir: 'desc' }}
        searchPlaceholder={t('hrOps.payroll.runsSearch')}
        toolbarActions={
          <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setPreparing(true)} data-testid="hr-payroll-prepare">
            {t('hrOps.payroll.prepare.open')}
          </DuncitButton>
        }
      />
      <FormDialog open={preparing} id="hr-prepare-payroll" title={t('hrOps.payroll.prepare.title')} onClose={() => setPreparing(false)}>
        <PreparePayrollForm defaultMonth={monthKeyOf(new Date())} onSubmit={prepare} onCancel={() => setPreparing(false)} />
      </FormDialog>
    </>
  );
}
