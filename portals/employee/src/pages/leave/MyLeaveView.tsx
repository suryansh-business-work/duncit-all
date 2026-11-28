import { useCallback, useRef, useState } from 'react';
import { Alert, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import { DuncitButton } from '@duncit/buttons';
import { formatDay, useTranslation } from '@duncit/app-settings';
import type { RowMenuItem } from '@duncit/table';
import { dayRange } from '../../lib/hr-format';
import ApplyLeaveDialog from './ApplyLeaveDialog';
import LeaveBalanceCards from './LeaveBalanceCards';
import LeaveNoteDialog from './LeaveNoteDialog';
import LeaveRequestsTable from './LeaveRequestsTable';
import UpcomingLeaveList from './UpcomingLeaveList';
import { MY_LEAVE_REQUESTS_TABLE, type LeaveOverviewRecord, type LeaveRequestRow } from './queries';
import { useLeaveActions } from './useLeaveActions';

/** My balances for this leave year, what is coming up, Apply, and every request I have made. */
export default function MyLeaveView({ overview }: Readonly<{ overview: LeaveOverviewRecord }>) {
  const { t } = useTranslation();
  const { apply, cancel } = useLeaveActions();
  const refetchRef = useRef<(() => void) | null>(null);
  const [applying, setApplying] = useState(false);
  const [cancelling, setCancelling] = useState<LeaveRequestRow | null>(null);

  const actions = useCallback(
    (row: LeaveRequestRow): RowMenuItem[] =>
      row.can_cancel
        ? [{ key: 'cancel', label: t('employeeSelf.leave.cancel'), icon: <EventBusyIcon fontSize="small" />, destructive: true, onClick: () => setCancelling(row) }]
        : [],
    [t],
  );
  const menuLabel = useCallback(
    (row: LeaveRequestRow) => t('employeeSelf.leave.rowActions', { vars: { type: row.leave_type_name, date: formatDay(row.start_date) } }),
    [t],
  );
  const refreshTable = (done: boolean) => {
    if (done) refetchRef.current?.();
    return done;
  };

  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('employeeSelf.leave.year', { vars: { from: formatDay(overview.leave_year_from), to: formatDay(overview.leave_year_to) } })}
        </Typography>
        {overview.can_apply && (
          <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setApplying(true)} data-testid="leave-apply">
            {t('employeeSelf.leave.apply')}
          </DuncitButton>
        )}
      </Stack>
      {!overview.can_apply && <Alert severity="info">{t('employeeSelf.leave.cannotApply')}</Alert>}
      <LeaveBalanceCards balances={overview.balances} />
      <UpcomingLeaveList upcoming={overview.upcoming} />
      <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 'fontWeightBold' }}>
        {t('employeeSelf.leave.requestsTitle')}
      </Typography>
      <LeaveRequestsTable
        query={MY_LEAVE_REQUESTS_TABLE}
        resultKey="myLeaveRequestsTable"
        tableId="employee-my-leave"
        ariaLabel={t('employeeSelf.leave.requestsTitle')}
        emptyText={t('employeeSelf.leave.requestsEmpty')}
        searchPlaceholder={t('employeeSelf.leave.requestsSearch')}
        withEmployee={false}
        actions={actions}
        menuLabel={menuLabel}
        refetchRef={refetchRef}
      />
      <ApplyLeaveDialog
        open={applying}
        types={overview.types}
        backdateDays={overview.backdate_days}
        onClose={() => setApplying(false)}
        onSubmit={async (input) => refreshTable(await apply(input))}
      />
      {cancelling && (
        <LeaveNoteDialog
          title={t('employeeSelf.leave.cancelTitle')}
          body={t('employeeSelf.leave.requestSummary', {
            vars: { type: cancelling.leave_type_name, dates: dayRange(t, cancelling.start_date, cancelling.end_date) },
          })}
          noteLabel={t('employeeSelf.leave.noteOptional')}
          submitLabel={t('employeeSelf.leave.cancel')}
          required={false}
          destructive
          onClose={() => setCancelling(null)}
          onSubmit={async (note) => refreshTable(await cancel(cancelling.id, note))}
        />
      )}
    </Stack>
  );
}
