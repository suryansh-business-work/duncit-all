import { useMutation } from '@apollo/client/react';
import { useHrWrite } from '../../../lib/useHrWrite';
import { CANCEL_HR_LEAVE_REQUEST, DECIDE_LEAVE_REQUEST, type LeaveRequestRow } from '../queries';
import type { LeaveDecisionKind } from './request-columns';

/**
 * HR deciding or cancelling one request. The answer is the request as it now
 * stands, handed to `onChanged` so the grid repaints just that row.
 */
export function useLeaveDecisions(onChanged: (row: LeaveRequestRow) => void) {
  const write = useHrWrite();
  const [decide] = useMutation(DECIDE_LEAVE_REQUEST);
  const [cancel] = useMutation(CANCEL_HR_LEAVE_REQUEST);

  const done = (row: LeaveRequestRow | null) => {
    if (row) onChanged(row);
    return row !== null;
  };

  return async (kind: LeaveDecisionKind, id: string, note: string): Promise<boolean> => {
    if (kind === 'cancel') {
      return done(await write('cancelHrLeaveRequest', async () => (await cancel({ variables: { id, note } })).data?.cancelHrLeaveRequest, 'hrOps.leave.cancelled'));
    }
    const approve = kind === 'approve';
    return done(
      await write(
        'decideLeaveRequest',
        async () => (await decide({ variables: { id, approve, note: note || null } })).data?.decideLeaveRequest,
        approve ? 'hrOps.leave.approved' : 'hrOps.leave.declined'
      )
    );
  };
}
