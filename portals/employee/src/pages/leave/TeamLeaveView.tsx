import { useCallback, useRef, useState } from 'react';
import { Stack, Typography } from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import HighlightOffIcon from '@mui/icons-material/HighlightOff';
import { useTranslation } from '@duncit/app-settings';
import type { RowMenuItem } from '@duncit/table';
import { dayCount, dayRange } from '../../lib/hr-format';
import LeaveNoteDialog from './LeaveNoteDialog';
import LeaveRequestsTable from './LeaveRequestsTable';
import { MY_TEAM_LEAVE_REQUESTS_TABLE, type LeaveRequestRow } from './queries';
import { useLeaveActions } from './useLeaveActions';

interface Decision {
  row: LeaveRequestRow;
  approve: boolean;
}

/** Requests from the people who report to me. A waiting one can be approved, or declined with a reason. */
export default function TeamLeaveView() {
  const { t } = useTranslation();
  const { decide } = useLeaveActions();
  const refetchRef = useRef<(() => void) | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);

  const actions = useCallback(
    (row: LeaveRequestRow): RowMenuItem[] =>
      row.status === 'PENDING'
        ? [
            { key: 'approve', label: t('employeeSelf.leave.approve'), icon: <CheckCircleOutlineIcon fontSize="small" />, onClick: () => setDecision({ row, approve: true }) },
            { key: 'decline', label: t('employeeSelf.leave.decline'), icon: <HighlightOffIcon fontSize="small" />, destructive: true, onClick: () => setDecision({ row, approve: false }) },
          ]
        : [],
    [t],
  );
  const menuLabel = useCallback((row: LeaveRequestRow) => t('employeeSelf.leave.teamRowActions', { vars: { name: row.employee_name } }), [t]);

  const submit = async ({ row, approve }: Decision, note: string | null) => {
    const done = await decide(row.id, approve, note);
    if (done) refetchRef.current?.();
    return done;
  };

  return (
    <Stack spacing={2}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('employeeSelf.leave.teamIntro')}
      </Typography>
      <LeaveRequestsTable
        query={MY_TEAM_LEAVE_REQUESTS_TABLE}
        resultKey="myTeamLeaveRequestsTable"
        tableId="employee-team-leave"
        ariaLabel={t('employeeSelf.leave.tabTeam')}
        emptyText={t('employeeSelf.leave.teamEmpty')}
        searchPlaceholder={t('employeeSelf.leave.teamSearch')}
        withEmployee
        actions={actions}
        menuLabel={menuLabel}
        refetchRef={refetchRef}
      />
      {decision && (
        <LeaveNoteDialog
          title={
            decision.approve
              ? t('employeeSelf.leave.approveTitle', { vars: { name: decision.row.employee_name } })
              : t('employeeSelf.leave.declineTitle', { vars: { name: decision.row.employee_name } })
          }
          body={t('employeeSelf.leave.decisionSummary', {
            vars: {
              type: decision.row.leave_type_name,
              dates: dayRange(t, decision.row.start_date, decision.row.end_date),
              days: dayCount(t, decision.row.days),
            },
          })}
          noteLabel={decision.approve ? t('employeeSelf.leave.noteOptional') : t('employeeSelf.leave.declineReason')}
          submitLabel={decision.approve ? t('employeeSelf.leave.approve') : t('employeeSelf.leave.decline')}
          required={!decision.approve}
          destructive={!decision.approve}
          onClose={() => setDecision(null)}
          onSubmit={(note) => submit(decision, note)}
        />
      )}
    </Stack>
  );
}
