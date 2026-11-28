import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import TuneIcon from '@mui/icons-material/Tune';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, clientTableFetch } from '@duncit/table';
import { QueryGuard, SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import YearPicker from '../../../../components/YearPicker';
import { useHrWrite } from '../../../../lib/useHrWrite';
import { ADJUST_HR_LEAVE_BALANCE, HR_LEAVE_BALANCES, type LeaveBalanceRow } from '../../../leave/queries';
import FormDialog from '../dialogs/FormDialog';
import { LeaveAdjustForm, type LeaveAdjustFormValues } from '../dialogs/leave-adjust-form';
import { getBalanceColumns } from './leave/balance-columns';
import LeaveAdjustmentsList from './leave/LeaveAdjustmentsList';

const getRowId = (row: LeaveBalanceRow) => row.leave_type.id;
const searchOf = (row: LeaveBalanceRow) => row.leave_type.name;

/**
 * The person's leave balances for a leave year (the current one first), HR's
 * adjustments to them, and a way to add or take away days. The server refuses
 * adjusting your own.
 */
export default function LeaveTab({ employeeId }: Readonly<{ employeeId: string }>) {
  const { t } = useTranslation();
  const write = useHrWrite();
  const [year, setYear] = useState<number | null>(null);
  const [adjusting, setAdjusting] = useState(false);
  const { data, loading, error } = useQuery(HR_LEAVE_BALANCES, { variables: { employee_id: employeeId, year }, fetchPolicy: 'cache-and-network' });
  const [adjust] = useMutation(ADJUST_HR_LEAVE_BALANCE, { refetchQueries: [HR_LEAVE_BALANCES] });
  const sheet = data?.hrLeaveBalances;
  // The server picks the current leave year until one is chosen here.
  const shownYear = sheet?.year ?? year;
  const columns = useMemo(() => getBalanceColumns(t), [t]);
  const balances = sheet?.balances;
  const fetchRows = useMemo(() => clientTableFetch(balances ?? [], searchOf, columns), [balances, columns]);
  const paidTypes = (balances ?? []).filter((row) => row.leave_type.paid).map((row) => ({ value: row.leave_type.id, label: row.leave_type.name }));

  const submit = async (leaveYear: number, values: LeaveAdjustFormValues) => {
    const input = { employee_id: employeeId, leave_year: leaveYear, ...values };
    const saved = await write('adjustHrLeaveBalance', async () => (await adjust({ variables: { input } })).data?.adjustHrLeaveBalance, 'hrOps.leave.balance.adjustedToast');
    if (saved) setAdjusting(false);
    return saved !== null;
  };

  return (
    <SectionCard
      title={t('hrOps.leave.balance.title')}
      subtitle={t('hrOps.leave.balance.hint')}
      action={
        <DuncitButton startIcon={<TuneIcon />} disabled={paidTypes.length === 0} onClick={() => setAdjusting(true)} data-testid="hr-leave-adjust-open">
          {t('hrOps.leave.balance.adjust')}
        </DuncitButton>
      }
    >
      <Stack spacing={2}>
        {shownYear !== null && <YearPicker year={shownYear} onChange={setYear} testId="hr-leave-year" />}
        <QueryGuard loading={loading && !data} error={data ? undefined : error} errorText={t('hrOps.common.loadFailed')}>
          <DuncitTable<LeaveBalanceRow>
            ariaLabel={t('hrOps.leave.balance.title')}
            tableId="hr-employee-leave-balances"
            columns={columns}
            fetchRows={fetchRows}
            getRowId={getRowId}
            emptyText={t('hrOps.leave.balance.empty')}
            searchPlaceholder={t('hrOps.leave.balance.search')}
          />
          {sheet && <LeaveAdjustmentsList adjustments={sheet.adjustments} />}
        </QueryGuard>
      </Stack>
      {/* Only a loaded sheet has paid types, so the dialog always knows its leave year. */}
      {sheet && (
        <FormDialog open={adjusting} id="hr-leave-adjust" title={t('hrOps.leave.balance.adjustTitle', { vars: { year: sheet.year } })} onClose={() => setAdjusting(false)}>
          <LeaveAdjustForm types={paidTypes} onSubmit={(values) => submit(sheet.year, values)} onCancel={() => setAdjusting(false)} />
        </FormDialog>
      )}
    </SectionCard>
  );
}
