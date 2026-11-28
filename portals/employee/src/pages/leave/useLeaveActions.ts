import { useMutation } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import type { LeaveRequestOutput } from '@duncit/forms/schemas';
import { runAction } from '../../lib/run-action';
import {
  APPLY_LEAVE,
  CANCEL_MY_LEAVE,
  DECIDE_LEAVE_REQUEST,
  MY_LEAVE_OVERVIEW,
  type ApplyLeaveData,
  type ApplyLeaveVars,
  type CancelMyLeaveData,
  type CancelMyLeaveVars,
  type DecideLeaveData,
  type DecideLeaveVars,
} from './queries';

/**
 * Every leave write the Employee console makes. Each refreshes the overview
 * (balances, upcoming, the team count); the caller refreshes its own table.
 */
export function useLeaveActions() {
  const { t } = useTranslation();
  const refetchQueries = [MY_LEAVE_OVERVIEW];
  const [applyLeave] = useMutation<ApplyLeaveData, ApplyLeaveVars>(APPLY_LEAVE, { refetchQueries });
  const [cancelMyLeave] = useMutation<CancelMyLeaveData, CancelMyLeaveVars>(CANCEL_MY_LEAVE, { refetchQueries });
  const [decideLeaveRequest] = useMutation<DecideLeaveData, DecideLeaveVars>(DECIDE_LEAVE_REQUEST, { refetchQueries });
  const failure = t('employeeSelf.leave.toast.failed');

  return {
    apply: (input: LeaveRequestOutput) =>
      runAction(() => applyLeave({ variables: { input } }), {
        where: 'LeavePage',
        action: 'applyLeave',
        success: t('employeeSelf.leave.toast.applied'),
        failure,
      }),
    cancel: (id: string, note: string | null) =>
      runAction(() => cancelMyLeave({ variables: { id, note } }), {
        where: 'LeavePage',
        action: 'cancelMyLeave',
        success: t('employeeSelf.leave.toast.cancelled'),
        failure,
      }),
    decide: (id: string, approve: boolean, note: string | null) =>
      runAction(() => decideLeaveRequest({ variables: { id, approve, note } }), {
        where: 'LeavePage',
        action: 'decideLeaveRequest',
        success: approve ? t('employeeSelf.leave.toast.approved') : t('employeeSelf.leave.toast.declined'),
        failure,
      }),
  };
}
